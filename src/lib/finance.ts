/**
 * Regras de negócio financeiras — funções puras, sem dependência de React ou armazenamento.
 * Todos os indicadores da aplicação (dashboard, relatórios, assistente) usam estas funções.
 */
import type { CategoryId, CreditCard, Goal, ISODate, Transaction } from '@/domain/types';
import { addMonthsToKey, diffInDays, diffInMonths, endOfMonth, monthKey, startOfMonth } from '@/utils/date';

/* ---------- Aritmética monetária em centavos (evita erros de ponto flutuante) ---------- */

export const toCents = (value: number) => Math.round(value * 100);
export const fromCents = (cents: number) => cents / 100;

export function sumAmounts(values: number[]): number {
  return fromCents(values.reduce((acc, v) => acc + toCents(v), 0));
}

export function roundMoney(value: number): number {
  return fromCents(toCents(value));
}

/* ---------- Filtros ---------- */

export interface DateRange {
  start: ISODate;
  end: ISODate;
}

export function inRange(t: Transaction, range: DateRange): boolean {
  return t.date >= range.start && t.date <= range.end;
}

export function filterByRange(txs: Transaction[], range: DateRange): Transaction[] {
  return txs.filter((t) => inRange(t, range));
}

/** Filtra estritamente pelo mês (`AAAA-MM`) — indicadores mensais nunca misturam meses. */
export function filterByMonth(txs: Transaction[], key: string): Transaction[] {
  return txs.filter((t) => monthKey(t.date) === key);
}

export function monthRange(key: string): DateRange {
  return { start: startOfMonth(key), end: endOfMonth(key) };
}

/* ---------- Indicadores ---------- */

export interface Totals {
  income: number;
  expense: number;
  /** Receitas - despesas. */
  balance: number;
  /** Mesma conta do saldo, aplicada a um período. */
  savings: number;
  /** (Economia / Receitas) * 100. `null` quando não há receitas no período. */
  savingsRate: number | null;
  count: number;
}

export function calcTotals(txs: Transaction[]): Totals {
  let incomeCents = 0;
  let expenseCents = 0;
  for (const t of txs) {
    if (t.type === 'income') incomeCents += toCents(t.amount);
    else expenseCents += toCents(t.amount);
  }
  const income = fromCents(incomeCents);
  const expense = fromCents(expenseCents);
  const savings = fromCents(incomeCents - expenseCents);
  return {
    income,
    expense,
    balance: savings,
    savings,
    savingsRate: savingsRate(income, savings),
    count: txs.length,
  };
}

export function savingsRate(income: number, savings: number): number | null {
  if (income <= 0) return null;
  return (savings / income) * 100;
}

/** Variação percentual. `null` quando a base é zero (não há comparação possível). */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

export interface CategoryTotal {
  category: CategoryId;
  total: number;
  /** Participação no total do tipo, em %. */
  share: number;
  count: number;
}

export function totalsByCategory(txs: Transaction[], type: Transaction['type'] = 'expense'): CategoryTotal[] {
  const map = new Map<CategoryId, { cents: number; count: number }>();
  let all = 0;
  for (const t of txs) {
    if (t.type !== type) continue;
    const c = toCents(t.amount);
    all += c;
    const entry = map.get(t.category) ?? { cents: 0, count: 0 };
    entry.cents += c;
    entry.count += 1;
    map.set(t.category, entry);
  }
  return [...map.entries()]
    .map(([category, { cents, count }]) => ({
      category,
      total: fromCents(cents),
      share: all > 0 ? (cents / all) * 100 : 0,
      count,
    }))
    .sort((a, b) => b.total - a.total);
}

export interface MonthPoint {
  key: string;
  income: number;
  expense: number;
  savings: number;
  savingsRate: number | null;
  count: number;
}

/** Série mensal terminando em `endKey`, com `months` pontos (meses sem dados = zero). */
export function monthlySeries(txs: Transaction[], endKey: string, months: number): MonthPoint[] {
  const keys = Array.from({ length: months }, (_, i) => addMonthsToKey(endKey, i - months + 1));
  const buckets = new Map<string, Transaction[]>(keys.map((k) => [k, []]));
  for (const t of txs) buckets.get(monthKey(t.date))?.push(t);
  return keys.map((key) => {
    const totals = calcTotals(buckets.get(key) ?? []);
    return {
      key,
      income: totals.income,
      expense: totals.expense,
      savings: totals.savings,
      savingsRate: totals.savingsRate,
      count: totals.count,
    };
  });
}

/** Mês mais antigo com transações (ou null). */
export function firstMonthWithData(txs: Transaction[]): string | null {
  if (txs.length === 0) return null;
  return monthKey(txs.reduce((min, t) => (t.date < min ? t.date : min), txs[0].date));
}

/**
 * Meses completos (anteriores ao mês corrente) que têm ao menos uma transação,
 * limitado aos `limit` mais recentes. Base das médias e projeções.
 */
export function completedMonthsWithData(txs: Transaction[], currentKey: string, limit = 3): MonthPoint[] {
  const first = firstMonthWithData(txs);
  if (!first || first >= currentKey) return [];
  const series = monthlySeries(txs, addMonthsToKey(currentKey, -1), limit);
  return series.filter((p) => p.key >= first && p.count > 0);
}

export interface Projection {
  /** Média mensal de economia usada como base. */
  averageMonthlySavings: number;
  averageMonthlyExpense: number;
  averageMonthlyIncome: number;
  /** Quantos meses de histórico foram usados. */
  basedOnMonths: number;
  /** Meses que faltam até o mês-alvo, incluindo o mês corrente. */
  monthsAhead: number;
  /** Economia já realizada no mês corrente. */
  currentMonthSavings: number;
  /** Valor projetado acumulado até o fim do mês-alvo. */
  projectedTotal: number;
}

/**
 * Projeta a economia acumulada do mês corrente até o fim de `targetKey`,
 * assumindo que cada mês repita a média dos últimos meses completos (até 3).
 * Retorna null se ainda não houver nenhum mês completo com dados.
 */
export function projectSavings(txs: Transaction[], currentKey: string, targetKey: string): Projection | null {
  const history = completedMonthsWithData(txs, currentKey, 3);
  if (history.length === 0) return null;
  const avg = (sel: (p: MonthPoint) => number) => sumAmounts(history.map(sel)) / history.length;
  const averageMonthlySavings = roundMoney(avg((p) => p.savings));
  const monthsAhead = Math.max(0, diffInMonths(currentKey, targetKey)) + 1;
  const currentMonthSavings = calcTotals(filterByMonth(txs, currentKey)).savings;
  const projectedTotal = roundMoney(averageMonthlySavings * monthsAhead);
  return {
    averageMonthlySavings,
    averageMonthlyExpense: roundMoney(avg((p) => p.expense)),
    averageMonthlyIncome: roundMoney(avg((p) => p.income)),
    basedOnMonths: history.length,
    monthsAhead,
    currentMonthSavings,
    projectedTotal,
  };
}

/* ---------- Metas ---------- */

/** (Valor acumulado / Valor desejado) * 100, limitado a 100%. */
export function goalProgress(goal: Pick<Goal, 'currentAmount' | 'targetAmount'>): number {
  if (goal.targetAmount <= 0) return 0;
  return Math.min(100, (goal.currentAmount / goal.targetAmount) * 100);
}

export function goalRemaining(goal: Pick<Goal, 'currentAmount' | 'targetAmount'>): number {
  return Math.max(0, roundMoney(goal.targetAmount - goal.currentAmount));
}

export interface GoalPlan {
  remaining: number;
  daysLeft: number | null;
  monthsLeft: number | null;
  /** Quanto guardar por mês para cumprir o prazo. */
  monthlyNeeded: number | null;
  status: 'done' | 'overdue' | 'on-track' | 'no-deadline';
}

export function goalPlan(goal: Goal, today: ISODate): GoalPlan {
  const remaining = goalRemaining(goal);
  if (remaining === 0) return { remaining, daysLeft: null, monthsLeft: null, monthlyNeeded: 0, status: 'done' };
  if (!goal.deadline) return { remaining, daysLeft: null, monthsLeft: null, monthlyNeeded: null, status: 'no-deadline' };
  const daysLeft = diffInDays(today, goal.deadline);
  if (daysLeft < 0) return { remaining, daysLeft, monthsLeft: 0, monthlyNeeded: null, status: 'overdue' };
  const monthsLeft = Math.max(1, Math.ceil(daysLeft / 30.44));
  return { remaining, daysLeft, monthsLeft, monthlyNeeded: roundMoney(remaining / monthsLeft), status: 'on-track' };
}

/* ---------- Cartões ---------- */

/** Limite total - limite utilizado. */
export function availableLimit(card: Pick<CreditCard, 'limit' | 'usedLimit'>): number {
  return roundMoney(card.limit - card.usedLimit);
}

export function limitUsage(card: Pick<CreditCard, 'limit' | 'usedLimit'>): number {
  if (card.limit <= 0) return 0;
  return Math.min(100, (card.usedLimit / card.limit) * 100);
}

/* ---------- Utilidades de período ---------- */

export function lastNDaysRange(today: ISODate, days: number): DateRange {
  const d = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, Number(today.slice(8, 10)));
  d.setDate(d.getDate() - (days - 1));
  const pad = (n: number) => String(n).padStart(2, '0');
  return { start: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, end: today };
}

export function sortByDateDesc(txs: Transaction[]): Transaction[] {
  return [...txs].sort((a, b) => (a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)));
}
