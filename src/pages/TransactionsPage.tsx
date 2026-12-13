import { useDeferredValue, useMemo, useState } from 'react';
import { ArrowLeftRight, Plus, Search, SearchX, X } from 'lucide-react';
import { CATEGORY_LIST } from '@/domain/categories';
import type { CategoryId, Transaction, TransactionType } from '@/domain/types';
import { useFinance } from '@/hooks/useFinance';
import { useToast } from '@/hooks/useToast';
import { useToday } from '@/hooks/useToday';
import { calcTotals, type DateRange, lastNDaysRange, monthRange } from '@/lib/finance';
import { addMonthsToKey, monthKey } from '@/utils/date';
import { formatBRL } from '@/utils/format';
import { normalize } from '@/services/assistant/parsers';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState, PageHeader, Segmented } from '@/components/ui/Feedback';
import { Input, Select } from '@/components/ui/Field';
import { TransactionFormModal } from '@/components/transactions/TransactionFormModal';
import { TransactionRow } from '@/components/transactions/TransactionRow';
import { cn } from '@/utils/cn';

type PeriodFilter = 'month' | 'last-month' | '30d' | '90d' | 'year' | 'all' | 'custom';
type SortKey = 'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc';

const PERIOD_OPTIONS: Array<{ value: PeriodFilter; label: string }> = [
  { value: 'month', label: 'Este mês' },
  { value: 'last-month', label: 'Mês passado' },
  { value: '30d', label: 'Últimos 30 dias' },
  { value: '90d', label: 'Últimos 90 dias' },
  { value: 'year', label: 'Este ano' },
  { value: 'all', label: 'Todo o período' },
  { value: 'custom', label: 'Personalizado' },
];

const SORT_OPTIONS: Array<{ value: SortKey; label: string }> = [
  { value: 'date-desc', label: 'Mais recentes' },
  { value: 'date-asc', label: 'Mais antigas' },
  { value: 'amount-desc', label: 'Maior valor' },
  { value: 'amount-asc', label: 'Menor valor' },
];

const PAGE_SIZE = 30;

function resolveRange(period: PeriodFilter, today: string, custom: { start: string; end: string }): DateRange | null {
  const key = monthKey(today);
  switch (period) {
    case 'month': return monthRange(key);
    case 'last-month': return monthRange(addMonthsToKey(key, -1));
    case '30d': return lastNDaysRange(today, 30);
    case '90d': return lastNDaysRange(today, 90);
    case 'year': return { start: `${today.slice(0, 4)}-01-01`, end: `${today.slice(0, 4)}-12-31` };
    case 'custom':
      if (!custom.start && !custom.end) return null;
      return { start: custom.start || '0000-01-01', end: custom.end || '9999-12-31' };
    default: return null;
  }
}

export default function TransactionsPage() {
  const { transactions, deleteTransaction } = useFinance();
  const toast = useToast();
  const today = useToday();

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [period, setPeriod] = useState<PeriodFilter>('month');
  const [custom, setCustom] = useState({ start: '', end: '' });
  const [type, setType] = useState<'all' | TransactionType>('all');
  const [category, setCategory] = useState<'all' | CategoryId>('all');
  const [sort, setSort] = useState<SortKey>('date-desc');
  const [visible, setVisible] = useState(PAGE_SIZE);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState<Transaction | null>(null);

  const customInvalid = period === 'custom' && custom.start && custom.end && custom.start > custom.end;

  const filtered = useMemo(() => {
    const range = customInvalid ? null : resolveRange(period, today, custom);
    const q = normalize(deferredSearch);
    const list = transactions.filter(
      (t) =>
        (!range || (t.date >= range.start && t.date <= range.end)) &&
        (type === 'all' || t.type === type) &&
        (category === 'all' || t.category === category) &&
        (!q || normalize(`${t.description} ${t.notes ?? ''}`).includes(q)),
    );
    const sorted = [...list];
    sorted.sort((a, b) => {
      switch (sort) {
        case 'date-asc': return a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt);
        case 'amount-desc': return b.amount - a.amount;
        case 'amount-asc': return a.amount - b.amount;
        default: return b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);
      }
    });
    return sorted;
  }, [transactions, period, custom, customInvalid, type, category, deferredSearch, sort, today]);

  const totals = useMemo(() => calcTotals(filtered), [filtered]);
  const hasFilters = search !== '' || period !== 'month' || type !== 'all' || category !== 'all';

  const resetFilters = () => {
    setSearch('');
    setPeriod('month');
    setCustom({ start: '', end: '' });
    setType('all');
    setCategory('all');
    setVisible(PAGE_SIZE);
  };

  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };

  return (
    <>
      <PageHeader
        title="Transações"
        description="Registre, filtre e acompanhe todas as suas movimentações."
        actions={<Button icon={Plus} onClick={openNew}>Nova transação</Button>}
      />

      <Card className="p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
            <Input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setVisible(PAGE_SIZE); }}
              placeholder="Pesquisar por descrição…"
              aria-label="Pesquisar transações por descrição"
              className="pl-10"
            />
          </div>
          <Select value={period} onChange={(e) => { setPeriod(e.target.value as PeriodFilter); setVisible(PAGE_SIZE); }} aria-label="Filtrar por período">
            {PERIOD_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
          <Select value={category} onChange={(e) => { setCategory(e.target.value as 'all' | CategoryId); setVisible(PAGE_SIZE); }} aria-label="Filtrar por categoria">
            <option value="all">Todas as categorias</option>
            {CATEGORY_LIST.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </Select>
          <Select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Ordenar transações">
            {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        </div>

        {period === 'custom' && (
          <div className="animate-fade-up mt-3 grid gap-3 sm:grid-cols-2 xl:w-1/2">
            <div>
              <label className="label" htmlFor="f-start">De</label>
              <Input id="f-start" type="date" value={custom.start} onChange={(e) => setCustom((c) => ({ ...c, start: e.target.value }))} aria-invalid={customInvalid || undefined} />
            </div>
            <div>
              <label className="label" htmlFor="f-end">Até</label>
              <Input id="f-end" type="date" value={custom.end} onChange={(e) => setCustom((c) => ({ ...c, end: e.target.value }))} aria-invalid={customInvalid || undefined} />
            </div>
            {customInvalid && <p className="text-xs text-expense-text sm:col-span-2" role="alert">A data inicial deve ser anterior à final.</p>}
          </div>
        )}

        <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
          <Segmented
            label="Filtrar por tipo"
            value={type}
            onChange={(v) => { setType(v); setVisible(PAGE_SIZE); }}
            options={[
              { value: 'all', label: 'Todas' },
              { value: 'income', label: 'Receitas' },
              { value: 'expense', label: 'Despesas' },
            ]}
          />
          <dl className="grid grid-cols-3 gap-4 text-right sm:flex sm:gap-6">
            <div>
              <dt className="text-[11px] text-ink-subtle">Receitas</dt>
              <dd className="num text-sm font-semibold text-income-text">{formatBRL(totals.income)}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-ink-subtle">Despesas</dt>
              <dd className="num text-sm font-semibold text-expense-text">{formatBRL(totals.expense)}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-ink-subtle">Resultado</dt>
              <dd className={cn('num text-sm font-semibold', totals.balance >= 0 ? 'text-ink' : 'text-expense-text')}>{formatBRL(totals.balance)}</dd>
            </div>
          </dl>
        </div>
      </Card>

      <Card className="mt-4 p-2 sm:p-3">
        <div className="flex items-center justify-between px-2 pt-1 pb-2 sm:px-3">
          <p className="text-xs text-ink-subtle" aria-live="polite">
            {filtered.length} {filtered.length === 1 ? 'transação encontrada' : 'transações encontradas'}
          </p>
          {hasFilters && (
            <button type="button" onClick={resetFilters} className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
              <X className="size-3" aria-hidden /> Limpar filtros
            </button>
          )}
        </div>
        {transactions.length === 0 ? (
          <EmptyState
            icon={ArrowLeftRight}
            title="Nenhuma transação registrada"
            description="Adicione sua primeira receita ou despesa para começar a acompanhar suas finanças."
            action={<Button icon={Plus} onClick={openNew}>Adicionar transação</Button>}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="Nada encontrado"
            description="Nenhuma transação corresponde aos filtros selecionados."
            action={<Button variant="secondary" onClick={resetFilters}>Limpar filtros</Button>}
          />
        ) : (
          <>
            <ul>
              {filtered.slice(0, visible).map((t) => (
                <TransactionRow
                  key={t.id}
                  transaction={t}
                  onEdit={(tx) => { setEditing(tx); setFormOpen(true); }}
                  onDelete={setDeleting}
                />
              ))}
            </ul>
            {filtered.length > visible && (
              <div className="flex justify-center p-3">
                <Button variant="secondary" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                  Mostrar mais ({filtered.length - visible} restantes)
                </Button>
              </div>
            )}
          </>
        )}
      </Card>

      <TransactionFormModal open={formOpen} transaction={editing} onClose={() => setFormOpen(false)} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Excluir transação?"
        message={deleting ? `"${deleting.description}" de ${formatBRL(deleting.amount)} será removida permanentemente e deixará de contar nos indicadores.` : ''}
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await deleteTransaction(deleting.id);
            toast.success('Transação excluída.');
          } catch {
            toast.error('Não foi possível excluir a transação.');
          }
        }}
      />
    </>
  );
}
