import { useMemo, useState } from 'react';
import { ChartColumn } from 'lucide-react';
import { CATEGORIES } from '@/domain/categories';
import type { CategoryId } from '@/domain/types';
import { useFinance } from '@/hooks/useFinance';
import { useToday } from '@/hooks/useToday';
import { calcTotals, filterByMonth, filterByRange, monthlySeries, percentChange, roundMoney, totalsByCategory } from '@/lib/finance';
import { addMonthsToKey, endOfMonth, monthKey, monthLabel, startOfMonth } from '@/utils/date';
import { formatBRL, formatPercent } from '@/utils/format';
import { cn } from '@/utils/cn';
import { Card, CardHeader } from '@/components/ui/Card';
import { EmptyState, PageHeader, Segmented } from '@/components/ui/Feedback';
import { Select } from '@/components/ui/Field';
import { Delta } from '@/components/ui/Delta';
import { IncomeExpenseChart } from '@/components/charts/IncomeExpenseChart';
import { TrendChart } from '@/components/charts/TrendChart';
import { CategoryBreakdown } from '@/components/charts/CategoryBreakdown';
import { CHART } from '@/components/charts/chartTheme';

type Range = '3' | '6' | '12';

export default function ReportsPage() {
  const { transactions } = useFinance();
  const today = useToday();
  const currentKey = monthKey(today);
  const [range, setRange] = useState<Range>('6');
  const months = Number(range);

  const series = useMemo(() => monthlySeries(transactions, currentKey, months), [transactions, currentKey, months]);
  const startKey = series[0].key;
  const rangeTx = useMemo(
    () => filterByRange(transactions, { start: startOfMonth(startKey), end: endOfMonth(currentKey) }),
    [transactions, startKey, currentKey],
  );
  const totals = useMemo(() => calcTotals(rangeTx), [rangeTx]);
  const categories = useMemo(() => totalsByCategory(rangeTx), [rangeTx]);

  const monthOptions = useMemo(() => Array.from({ length: 12 }, (_, i) => addMonthsToKey(currentKey, -i)), [currentKey]);
  const [cmpA, setCmpA] = useState(currentKey);
  const [cmpB, setCmpB] = useState(addMonthsToKey(currentKey, -1));
  const comparison = useMemo(() => {
    const a = filterByMonth(transactions, cmpA);
    const b = filterByMonth(transactions, cmpB);
    const ta = calcTotals(a);
    const tb = calcTotals(b);
    const ca = new Map(totalsByCategory(a).map((c) => [c.category, c.total]));
    const cb = new Map(totalsByCategory(b).map((c) => [c.category, c.total]));
    const cats = [...new Set<CategoryId>([...ca.keys(), ...cb.keys()])]
      .map((c) => ({ category: c, a: ca.get(c) ?? 0, b: cb.get(c) ?? 0 }))
      .sort((x, y) => Math.max(y.a, y.b) - Math.max(x.a, x.b));
    return { ta, tb, cats };
  }, [transactions, cmpA, cmpB]);

  if (transactions.length === 0) {
    return (
      <>
        <PageHeader title="Relatórios" description="Entenda a evolução das suas finanças ao longo do tempo." />
        <Card>
          <EmptyState icon={ChartColumn} title="Sem dados para relatórios" description="Registre receitas e despesas para ver gráficos e comparativos." />
        </Card>
      </>
    );
  }

  const rateSeries = series.map((p) => ({ key: p.key, rate: p.savingsRate === null ? null : roundMoney(p.savingsRate) }));
  const savingsSeries = series.map((p) => ({ key: p.key, savings: p.savings }));

  return (
    <>
      <PageHeader
        title="Relatórios"
        description="Entenda a evolução das suas finanças ao longo do tempo."
        actions={
          <Segmented
            label="Período do relatório"
            value={range}
            onChange={setRange}
            options={[
              { value: '3', label: '3 meses' },
              { value: '6', label: '6 meses' },
              { value: '12', label: '12 meses' },
            ]}
          />
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Receitas no período', value: formatBRL(totals.income), cls: 'text-income-text' },
          { label: 'Despesas no período', value: formatBRL(totals.expense), cls: 'text-expense-text' },
          { label: 'Economia acumulada', value: formatBRL(totals.savings), cls: totals.savings >= 0 ? 'text-ink' : 'text-expense-text' },
          { label: 'Taxa de economia', value: totals.savingsRate === null ? '—' : formatPercent(totals.savingsRate), cls: 'text-accent' },
        ].map((s) => (
          <Card key={s.label} className="p-5">
            <p className="text-xs text-ink-muted">{s.label}</p>
            <p className={cn('num mt-2 text-2xl font-semibold', s.cls)}>{s.value}</p>
            <p className="mt-1 text-[11px] text-ink-subtle">{monthLabel(startKey, 'short')} a {monthLabel(currentKey, 'short')}</p>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <CardHeader title="Evolução de receitas e despesas" description="Totais por mês" />
          <div className="mt-4"><IncomeExpenseChart data={series} height={280} /></div>
        </Card>
        <Card className="p-5">
          <CardHeader title="Gastos por categoria" description={`Últimos ${months} meses`} />
          <div className="mt-5">
            {categories.length ? <CategoryBreakdown items={categories} limit={7} /> : <p className="text-sm text-ink-muted">Sem despesas no período.</p>}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <CardHeader title="Economia mensal" description="Receitas − despesas de cada mês" />
          <div className="mt-2">
            <TrendChart data={savingsSeries} series={[{ key: 'savings', label: 'Economia', color: CHART.savings }]} referenceY={0} ariaLabel="Gráfico de linha da economia mensal" />
          </div>
        </Card>
        <Card className="p-5">
          <CardHeader title="Taxa de economia" description="Linha tracejada: referência de 20%" />
          <div className="mt-2">
            <TrendChart data={rateSeries} series={[{ key: 'rate', label: 'Taxa de economia', color: CHART.savings }]} format="percent" referenceY={20} ariaLabel="Gráfico de linha da taxa de economia mensal" />
          </div>
        </Card>
      </div>

      <Card className="mt-4 p-5">
        <CardHeader
          title="Comparativo entre períodos"
          description="Escolha dois meses para comparar"
          action={
            <div className="flex items-center gap-2">
              <Select value={cmpA} onChange={(e) => setCmpA(e.target.value)} aria-label="Primeiro mês" className="h-9 w-36 text-xs">
                {monthOptions.map((k) => <option key={k} value={k}>{monthLabel(k, 'short')}</option>)}
              </Select>
              <span className="text-xs text-ink-subtle">vs</span>
              <Select value={cmpB} onChange={(e) => setCmpB(e.target.value)} aria-label="Segundo mês" className="h-9 w-36 text-xs">
                {monthOptions.map((k) => <option key={k} value={k}>{monthLabel(k, 'short')}</option>)}
              </Select>
            </div>
          }
          className="flex-col sm:flex-row"
        />
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {([
            ['Receitas', comparison.ta.income, comparison.tb.income, true],
            ['Despesas', comparison.ta.expense, comparison.tb.expense, false],
            ['Economia', comparison.ta.savings, comparison.tb.savings, true],
          ] as const).map(([label, a, b, good]) => (
            <div key={label} className="rounded-xl border border-line bg-surface-2/50 p-4">
              <p className="text-xs text-ink-muted">{label}</p>
              <p className="num mt-1.5 text-lg font-semibold text-ink">{formatBRL(a)}</p>
              <p className="num mt-0.5 text-xs text-ink-subtle">{formatBRL(b)} em {monthLabel(cmpB, 'short')}</p>
              <div className="mt-2"><Delta value={percentChange(a, b)} positiveIsGood={good} suffix={`vs ${monthLabel(cmpB, 'short')}`} /></div>
            </div>
          ))}
        </div>
        {cmpA === currentKey && today < endOfMonth(currentKey) && (
          <p className="mt-3 text-xs text-ink-subtle">{monthLabel(currentKey)} ainda está em andamento: valores parciais.</p>
        )}
        {comparison.cats.length > 0 && (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <caption className="sr-only">Despesas por categoria nos dois meses comparados</caption>
              <thead>
                <tr className="border-b border-line text-left text-xs text-ink-subtle">
                  <th scope="col" className="py-2 font-medium">Categoria</th>
                  <th scope="col" className="py-2 text-right font-medium">{monthLabel(cmpA, 'short')}</th>
                  <th scope="col" className="py-2 text-right font-medium">{monthLabel(cmpB, 'short')}</th>
                  <th scope="col" className="py-2 text-right font-medium">Diferença</th>
                </tr>
              </thead>
              <tbody>
                {comparison.cats.map((c) => {
                  const diff = roundMoney(c.a - c.b);
                  return (
                    <tr key={c.category} className="border-b border-line/60 last:border-0">
                      <th scope="row" className="py-2.5 text-left font-normal text-ink-muted">{CATEGORIES[c.category].label}</th>
                      <td className="num py-2.5 text-right text-ink">{formatBRL(c.a)}</td>
                      <td className="num py-2.5 text-right text-ink-muted">{formatBRL(c.b)}</td>
                      <td className={cn('num py-2.5 text-right font-medium', diff > 0 ? 'text-expense-text' : diff < 0 ? 'text-income-text' : 'text-ink-subtle')}>
                        {diff > 0 ? '+' : diff < 0 ? '−' : ''}{formatBRL(Math.abs(diff))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="mt-4 p-5">
        <CardHeader title="Histórico financeiro" description="Resumo mês a mês (também serve como tabela dos gráficos)" />
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <caption className="sr-only">Histórico mensal de receitas, despesas, economia e taxa de economia</caption>
            <thead>
              <tr className="border-b border-line text-left text-xs text-ink-subtle">
                <th scope="col" className="py-2 font-medium">Mês</th>
                <th scope="col" className="py-2 text-right font-medium">Receitas</th>
                <th scope="col" className="py-2 text-right font-medium">Despesas</th>
                <th scope="col" className="py-2 text-right font-medium">Economia</th>
                <th scope="col" className="py-2 text-right font-medium">Taxa</th>
              </tr>
            </thead>
            <tbody>
              {[...series].reverse().map((p) => (
                <tr key={p.key} className="border-b border-line/60 last:border-0">
                  <th scope="row" className="py-2.5 text-left font-normal text-ink-muted first-letter:uppercase">
                    {monthLabel(p.key)}
                    {p.key === currentKey && <span className="ml-1.5 text-[11px] text-ink-subtle">(parcial)</span>}
                  </th>
                  <td className="num py-2.5 text-right text-income-text">{formatBRL(p.income)}</td>
                  <td className="num py-2.5 text-right text-expense-text">{formatBRL(p.expense)}</td>
                  <td className={cn('num py-2.5 text-right font-medium', p.savings >= 0 ? 'text-ink' : 'text-expense-text')}>{formatBRL(p.savings)}</td>
                  <td className="num py-2.5 text-right text-ink-muted">{p.savingsRate === null ? '—' : formatPercent(p.savingsRate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
