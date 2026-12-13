/**
 * Alertas e recomendações derivados exclusivamente dos dados registrados.
 * Compartilhado entre Dashboard, Educação Financeira e Assistente.
 */
import { CATEGORIES } from '@/domain/categories';
import type { CreditCard, Goal, ISODate, Transaction } from '@/domain/types';
import { addMonthsToKey, monthKey, monthLabel } from '@/utils/date';
import { formatBRL, formatPercent } from '@/utils/format';
import {
  calcTotals,
  completedMonthsWithData,
  filterByMonth,
  goalPlan,
  goalProgress,
  limitUsage,
  percentChange,
  totalsByCategory,
} from './finance';

export type InsightLevel = 'critical' | 'warning' | 'good' | 'info';

export interface Insight {
  id: string;
  level: InsightLevel;
  title: string;
  message: string;
  /** Pergunta sugerida para aprofundar no assistente. */
  ask?: string;
}

export interface InsightInput {
  transactions: Transaction[];
  goals: Goal[];
  cards: CreditCard[];
  today: ISODate;
}

const LEVEL_ORDER: Record<InsightLevel, number> = { critical: 0, warning: 1, info: 2, good: 3 };

export function buildInsights({ transactions, goals, cards, today }: InsightInput): Insight[] {
  const insights: Insight[] = [];
  const current = monthKey(today);
  const previous = addMonthsToKey(current, -1);
  const cur = calcTotals(filterByMonth(transactions, current));
  const prev = calcTotals(filterByMonth(transactions, previous));

  if (transactions.length === 0) {
    return [
      {
        id: 'no-data',
        level: 'info',
        title: 'Comece registrando suas movimentações',
        message: 'Adicione receitas e despesas para receber alertas e recomendações personalizadas.',
      },
    ];
  }

  if (cur.count === 0) {
    insights.push({
      id: 'no-month-data',
      level: 'info',
      title: `Nenhum lançamento em ${monthLabel(current)}`,
      message: 'Registre as movimentações deste mês para manter os indicadores atualizados.',
    });
  }

  if (cur.expense > cur.income && cur.expense > 0) {
    insights.push({
      id: 'overspending',
      level: 'critical',
      title: 'Despesas acima das receitas',
      message: `Neste mês você gastou ${formatBRL(cur.expense - cur.income)} a mais do que recebeu.`,
      ask: 'Quais despesas posso reduzir?',
    });
  }

  const change = percentChange(cur.expense, prev.expense);
  if (change !== null && change >= 15 && prev.count > 0) {
    insights.push({
      id: 'expense-up',
      level: 'warning',
      title: 'Gastos em alta',
      message: `Suas despesas deste mês já estão ${formatPercent(change)} acima de ${monthLabel(previous)}.`,
      ask: 'Compare este mês com o mês passado',
    });
  }

  // Categoria que mais cresceu frente à média dos meses completos.
  const history = completedMonthsWithData(transactions, current, 3);
  if (history.length > 0) {
    const histTx = transactions.filter((t) => history.some((h) => h.key === monthKey(t.date)));
    const avgByCat = new Map(totalsByCategory(histTx).map((c) => [c.category, c.total / history.length]));
    const spikes = totalsByCategory(filterByMonth(transactions, current))
      .map((c) => ({ ...c, avg: avgByCat.get(c.category) ?? 0 }))
      .filter((c) => c.avg > 50 && c.total > c.avg * 1.3 && c.total - c.avg >= 100)
      .sort((a, b) => b.total - b.avg - (a.total - a.avg));
    if (spikes[0]) {
      const s = spikes[0];
      insights.push({
        id: `spike-${s.category}`,
        level: 'warning',
        title: `${CATEGORIES[s.category].label} acima do seu padrão`,
        message: `${formatBRL(s.total)} este mês, contra uma média de ${formatBRL(s.avg)} nos meses anteriores.`,
        ask: `Quanto gastei com ${CATEGORIES[s.category].label.toLowerCase()} este mês?`,
      });
    }
  }

  const byCat = totalsByCategory(filterByMonth(transactions, current));
  const top = byCat[0];
  if (top && top.share >= 40 && cur.expense > 0 && !CATEGORIES[top.category].essential) {
    insights.push({
      id: 'concentration',
      level: 'warning',
      title: 'Gastos concentrados',
      message: `${CATEGORIES[top.category].label} representa ${formatPercent(top.share)} das despesas do mês.`,
      ask: 'Qual categoria está consumindo mais dinheiro?',
    });
  }

  for (const card of cards) {
    const usage = limitUsage(card);
    if (usage >= 80) {
      insights.push({
        id: `card-${card.id}`,
        level: usage >= 95 ? 'critical' : 'warning',
        title: `Limite do ${card.name} quase no fim`,
        message: `${formatPercent(usage)} do limite já está comprometido.`,
        ask: 'Como estão meus cartões?',
      });
    }
  }

  for (const goal of goals) {
    const plan = goalPlan(goal, today);
    if (plan.status === 'overdue') {
      insights.push({
        id: `goal-overdue-${goal.id}`,
        level: 'warning',
        title: `Prazo da meta "${goal.name}" vencido`,
        message: `Faltam ${formatBRL(plan.remaining)}. Que tal revisar o prazo ou o valor?`,
      });
    } else if (plan.status === 'on-track' && plan.daysLeft !== null && plan.daysLeft <= 60 && goalProgress(goal) < 70) {
      insights.push({
        id: `goal-near-${goal.id}`,
        level: 'info',
        title: `Meta "${goal.name}" com prazo próximo`,
        message: `Faltam ${plan.daysLeft} dias e ${formatBRL(plan.remaining)}. Seria preciso guardar ${formatBRL(plan.monthlyNeeded ?? 0)}/mês.`,
        ask: 'Como estão minhas metas?',
      });
    }
  }

  if (cur.savingsRate !== null && cur.savingsRate >= 20) {
    insights.push({
      id: 'good-savings',
      level: 'good',
      title: 'Ótima taxa de economia',
      message: `Você está guardando ${formatPercent(cur.savingsRate)} das receitas deste mês. Continue assim!`,
    });
  } else if (prev.savingsRate !== null && prev.savingsRate >= 20 && cur.count === 0) {
    insights.push({
      id: 'good-savings-prev',
      level: 'good',
      title: 'Mês anterior positivo',
      message: `Em ${monthLabel(previous)} você economizou ${formatPercent(prev.savingsRate)} das receitas.`,
    });
  }

  return insights.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
}
