import { useMemo } from 'react';
import { addMonthsToKey, monthKey } from '@/utils/date';
import { calcTotals, filterByMonth, percentChange, totalsByCategory } from '@/lib/finance';
import { useFinance } from './useFinance';
import { useToday } from './useToday';

/** Indicadores do mês corrente e do anterior, calculados a partir das transações salvas. */
export function useMonthSummary() {
  const { transactions } = useFinance();
  const today = useToday();

  return useMemo(() => {
    const currentKey = monthKey(today);
    const previousKey = addMonthsToKey(currentKey, -1);
    const currentTx = filterByMonth(transactions, currentKey);
    const current = calcTotals(currentTx);
    const previous = calcTotals(filterByMonth(transactions, previousKey));
    const overall = calcTotals(transactions);
    return {
      today,
      currentKey,
      previousKey,
      current,
      previous,
      /** Saldo acumulado = todas as receitas - todas as despesas registradas. */
      balance: overall.balance,
      categories: totalsByCategory(currentTx),
      change: {
        income: percentChange(current.income, previous.income),
        expense: percentChange(current.expense, previous.expense),
        savings: percentChange(current.savings, previous.savings),
      },
    };
  }, [transactions, today]);
}
