import { useMemo, useState } from 'react';
import { BookOpen, ChevronDown, Lightbulb, type LucideIcon, PiggyBank, Repeat, ShieldCheck, Sprout, Target } from 'lucide-react';
import { CATEGORIES } from '@/domain/categories';
import { useFinance } from '@/hooks/useFinance';
import { useToday } from '@/hooks/useToday';
import {
  calcTotals,
  completedMonthsWithData,
  filterByMonth,
  limitUsage,
  sumAmounts,
  totalsByCategory,
} from '@/lib/finance';
import { monthKey, monthLabel } from '@/utils/date';
import { formatBRL, formatPercent } from '@/utils/format';
import { cn } from '@/utils/cn';
import { Card, CardHeader } from '@/components/ui/Card';
import { PageHeader, ProgressBar } from '@/components/ui/Feedback';
import { ButtonLink } from '@/components/ui/Button';

interface Article {
  id: string;
  icon: LucideIcon;
  title: string;
  summary: string;
  points: string[];
}

const ARTICLES: Article[] = [
  {
    id: 'organizacao',
    icon: BookOpen,
    title: 'Organização financeira',
    summary: 'Saber para onde o dinheiro vai é o primeiro passo para decidir para onde ele deve ir.',
    points: [
      'Registre todas as entradas e saídas, inclusive as pequenas: o cafezinho diário vira centenas de reais no mês.',
      'Separe gastos fixos (aluguel, contas) de variáveis (lazer, delivery). Os variáveis são onde você tem mais controle.',
      'Reserve 10 minutos por semana para revisar seus lançamentos. Constância vale mais que perfeição.',
    ],
  },
  {
    id: 'reserva',
    icon: ShieldCheck,
    title: 'Reserva de emergência',
    summary: 'Um colchão financeiro para imprevistos evita dívidas caras quando algo sai do planejado.',
    points: [
      'Referência comum: de 3 a 6 meses do seu custo de vida mensal.',
      'Deixe esse dinheiro em uma aplicação de baixo risco e com resgate rápido.',
      'Use apenas para emergências reais, como saúde, perda de renda ou consertos urgentes, e reponha assim que possível.',
    ],
  },
  {
    id: 'controle',
    icon: Repeat,
    title: 'Controle de gastos',
    summary: 'Pequenos ajustes recorrentes têm mais impacto do que cortes radicais difíceis de manter.',
    points: [
      'Revise assinaturas a cada trimestre e cancele o que não usa.',
      'Para compras não planejadas, espere 48 horas antes de decidir.',
      'Defina um teto mensal para categorias flexíveis, como lazer, delivery e compras, e acompanhe aqui no app.',
    ],
  },
  {
    id: 'objetivos',
    icon: Target,
    title: 'Planejamento de objetivos',
    summary: 'Metas com valor e prazo viram um plano mensal concreto.',
    points: [
      'Transforme sonhos em números: "viajar" vira "R$ 4.000 até dezembro".',
      'Divida o valor pelo número de meses para saber quanto guardar por mês.',
      'Priorize: reserva de emergência primeiro, depois os demais objetivos.',
    ],
  },
  {
    id: 'habitos',
    icon: Sprout,
    title: 'Hábitos financeiros saudáveis',
    summary: 'Automatizar boas decisões reduz a dependência de força de vontade.',
    points: [
      'Pague-se primeiro: separe o valor da economia logo que receber, não o que sobrar no fim do mês.',
      'Pague a fatura do cartão integralmente. O rotativo tem juros entre os mais altos do mercado.',
      'Uma referência simples de divisão da renda é a regra 50/30/20: 50% necessidades, 30% desejos e 20% objetivos.',
    ],
  },
];

interface Recommendation {
  title: string;
  message: string;
  tone: 'good' | 'attention' | 'neutral';
  action?: { label: string; to: string };
}

export default function EducationPage() {
  const { transactions, goals, cards } = useFinance();
  const today = useToday();
  const [open, setOpen] = useState<string | null>('organizacao');

  const analysis = useMemo(() => {
    const current = monthKey(today);
    const history = completedMonthsWithData(transactions, current, 3);
    const refKey = history.length ? history[history.length - 1].key : current;
    const refTx = filterByMonth(transactions, refKey);
    const totals = calcTotals(refTx);
    const cats = totalsByCategory(refTx);
    const needs = sumAmounts(cats.filter((c) => CATEGORIES[c.category].essential).map((c) => c.total));
    const wants = sumAmounts(cats.filter((c) => !CATEGORIES[c.category].essential).map((c) => c.total));
    const avgExpense = history.length ? sumAmounts(history.map((h) => h.expense)) / history.length : totals.expense;
    return { refKey, totals, cats, needs, wants, avgExpense, hasHistory: history.length > 0 };
  }, [transactions, today]);

  const recommendations = useMemo<Recommendation[]>(() => {
    const recs: Recommendation[] = [];
    if (transactions.length === 0) {
      return [{ title: 'Comece pelo registro', message: 'Registre suas receitas e despesas por algumas semanas. Assim conseguimos gerar recomendações personalizadas.', tone: 'neutral', action: { label: 'Registrar transação', to: '/transacoes' } }];
    }
    const { totals, avgExpense, cats } = analysis;

    const reserveGoal = goals.find((g) => /reserva|emerg/i.test(g.name));
    if (avgExpense > 0) {
      const ideal = avgExpense * 6;
      if (!reserveGoal) {
        recs.push({ title: 'Crie sua reserva de emergência', message: `Seu custo médio é de ${formatBRL(avgExpense)}/mês. Uma reserva de 6 meses seria de cerca de ${formatBRL(ideal)}.`, tone: 'attention', action: { label: 'Criar meta', to: '/metas' } });
      } else {
        const months = reserveGoal.currentAmount / avgExpense;
        recs.push({
          title: 'Sua reserva de emergência',
          message: `Hoje ela cobre cerca de ${months.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${months >= 1 && months < 2 ? 'mês' : 'meses'} do seu custo de vida (${formatBRL(avgExpense)}/mês).${months < 3 ? ' Priorizar chegar a 3 meses traz mais segurança.' : ' Ótima proteção!'}`,
          tone: months >= 3 ? 'good' : 'attention',
        });
      }
    }

    if (totals.savingsRate !== null) {
      recs.push(
        totals.savingsRate >= 20
          ? { title: 'Taxa de economia saudável', message: `Em ${monthLabel(analysis.refKey)} você guardou ${formatPercent(totals.savingsRate)} da renda. Continue automatizando esse hábito.`, tone: 'good' }
          : { title: 'Aumente sua taxa de economia', message: `Em ${monthLabel(analysis.refKey)} você guardou ${formatPercent(Math.max(0, totals.savingsRate))} da renda. Tente chegar a 20% com pequenos ajustes.`, tone: 'attention', action: { label: 'Pedir um plano à IA', to: '/assistente?q=Quais despesas posso reduzir?' } },
      );
    }

    const flexible = cats.find((c) => !CATEGORIES[c.category].essential && c.category !== 'investimentos');
    if (flexible && flexible.share >= 15) {
      recs.push({ title: `Atenção com ${CATEGORIES[flexible.category].label}`, message: `Essa categoria flexível representou ${formatPercent(flexible.share)} das despesas de ${monthLabel(analysis.refKey)}. Definir um teto mensal ajuda a manter o controle.`, tone: 'attention' });
    }

    const highCard = cards.find((c) => limitUsage(c) >= 70);
    if (highCard) {
      recs.push({ title: 'Uso elevado do cartão', message: `O ${highCard.name} está com ${formatPercent(limitUsage(highCard))} do limite comprometido. Evite novos parcelamentos até a fatura baixar.`, tone: 'attention', action: { label: 'Ver cartões', to: '/cartoes' } });
    }

    if (goals.length === 0) {
      recs.push({ title: 'Defina objetivos', message: 'Pessoas com metas claras tendem a manter a disciplina por mais tempo. Que tal criar a primeira?', tone: 'neutral', action: { label: 'Criar meta', to: '/metas' } });
    }
    return recs;
  }, [analysis, goals, cards, transactions.length]);

  const { totals, needs, wants } = analysis;
  const rule = totals.income > 0
    ? [
        { label: 'Necessidades', ideal: 50, actual: (needs / totals.income) * 100 },
        { label: 'Desejos', ideal: 30, actual: (wants / totals.income) * 100 },
        { label: 'Economia', ideal: 20, actual: Math.max(0, (totals.savings / totals.income) * 100) },
      ]
    : null;

  return (
    <>
      <PageHeader title="Educação financeira" description="Conteúdos curtos e recomendações baseadas nos seus hábitos." />

      <div className="grid gap-4 xl:grid-cols-5">
        <div className="space-y-4 xl:col-span-3">
          <Card className="p-5">
            <CardHeader title="Recomendações para você" description="Geradas a partir dos dados que você registrou" />
            <ul className="mt-4 space-y-3">
              {recommendations.map((r) => (
                <li key={r.title} className="flex gap-3 rounded-xl border border-line bg-surface-2/50 p-4">
                  <span
                    className={cn(
                      'grid size-8 shrink-0 place-items-center rounded-lg',
                      r.tone === 'good' ? 'bg-income/12 text-income-text' : r.tone === 'attention' ? 'bg-warning/12 text-warning' : 'bg-accent/12 text-accent',
                    )}
                  >
                    {r.tone === 'good' ? <PiggyBank className="size-4" aria-hidden /> : <Lightbulb className="size-4" aria-hidden />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink">{r.title}</p>
                    <p className="mt-1 text-sm text-ink-muted">{r.message}</p>
                    {r.action && (
                      <ButtonLink to={r.action.to} variant="ghost" size="sm" className="mt-2 -ml-3 text-accent hover:text-accent">
                        {r.action.label} →
                      </ButtonLink>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          <div className="space-y-3">
            {ARTICLES.map((a) => {
              const isOpen = open === a.id;
              return (
                <Card key={a.id} className="overflow-hidden">
                  <h2>
                    <button
                      type="button"
                      onClick={() => setOpen(isOpen ? null : a.id)}
                      aria-expanded={isOpen}
                      aria-controls={`art-${a.id}`}
                      className="flex w-full items-center gap-4 p-5 text-left transition hover:bg-surface-2/40"
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent/12 text-accent">
                        <a.icon className="size-5" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-ink">{a.title}</span>
                        <span className="mt-0.5 block text-sm text-ink-muted">{a.summary}</span>
                      </span>
                      <ChevronDown className={cn('size-4 shrink-0 text-ink-subtle transition', isOpen && 'rotate-180')} aria-hidden />
                    </button>
                  </h2>
                  {isOpen && (
                    <ul id={`art-${a.id}`} className="animate-fade-up space-y-2.5 border-t border-line px-5 py-4 pl-[76px]">
                      {a.points.map((p) => (
                        <li key={p} className="flex gap-2 text-sm text-ink-muted">
                          <span className="mt-2 size-1 shrink-0 rounded-full bg-accent" aria-hidden />
                          {p}
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              );
            })}
          </div>
        </div>

        <div className="space-y-4 xl:col-span-2">
          <Card className="p-5">
            <CardHeader title="Regra 50/30/20 aplicada a você" description={rule ? `Base: ${monthLabel(analysis.refKey)}${analysis.hasHistory ? '' : ' (parcial)'}` : undefined} />
            {rule ? (
              <ul className="mt-5 space-y-4">
                {rule.map((r) => {
                  const over = r.label === 'Economia' ? r.actual < r.ideal : r.actual > r.ideal;
                  return (
                    <li key={r.label}>
                      <div className="flex justify-between text-sm">
                        <span className="text-ink-muted">{r.label}</span>
                        <span className="num text-ink">
                          {formatPercent(r.actual)} <span className="text-xs text-ink-subtle">/ ideal {r.ideal}%</span>
                        </span>
                      </div>
                      <ProgressBar value={r.actual} tone={over ? 'warning' : 'income'} label={`${r.label}: ${formatPercent(r.actual)} da renda`} className="mt-2" />
                    </li>
                  );
                })}
                <li className="pt-1 text-xs leading-relaxed text-ink-subtle">
                  Necessidades: moradia, alimentação, transporte, saúde e educação. Desejos: demais despesas. A regra é uma referência, não uma obrigação.
                </li>
              </ul>
            ) : (
              <p className="mt-4 text-sm text-ink-muted">Registre receitas para ver como sua renda se distribui.</p>
            )}
          </Card>

          <Card className="border-accent/20 p-5">
            <p className="text-sm font-semibold text-ink">Tem uma dúvida específica?</p>
            <p className="mt-1 text-sm text-ink-muted">O assistente explica conceitos usando os seus próprios números.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {['O que é reserva de emergência?', 'O que é taxa de economia?', 'Explique a regra 50/30/20'].map((q) => (
                <ButtonLink key={q} to={`/assistente?q=${encodeURIComponent(q)}`} variant="secondary" size="sm">
                  {q}
                </ButtonLink>
              ))}
            </div>
          </Card>

          <p className="px-1 text-xs leading-relaxed text-ink-subtle">
            Os conteúdos do FinanSmart AI são educativos e não substituem a orientação de um profissional certificado. O app não recomenda produtos financeiros nem promete rentabilidade.
          </p>
        </div>
      </div>
    </>
  );
}
