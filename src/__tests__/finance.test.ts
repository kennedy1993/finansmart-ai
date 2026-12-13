import { describe, expect, it } from 'vitest';
import {
  availableLimit,
  calcTotals,
  filterByMonth,
  goalPlan,
  goalProgress,
  monthlySeries,
  percentChange,
  projectSavings,
  totalsByCategory,
} from '@/lib/finance';
import { formatBRL, formatDate, parseMoneyInput } from '@/utils/format';
import { tx } from './helpers';

describe('cálculos financeiros', () => {
  const data = [
    tx({ type: 'income', amount: 5000, date: '2026-11-05', category: 'salario' }),
    tx({ amount: 1200.1, date: '2026-11-10', category: 'moradia' }),
    tx({ amount: 0.2, date: '2026-11-11', category: 'alimentacao' }),
    tx({ amount: 0.1, date: '2026-11-12', category: 'alimentacao' }),
    tx({ type: 'income', amount: 4000, date: '2026-12-05', category: 'salario' }),
    tx({ amount: 1000, date: '2026-12-08', category: 'lazer' }),
  ];

  it('saldo = receitas - despesas, sem erro de ponto flutuante', () => {
    const t = calcTotals(data);
    expect(t.income).toBe(9000);
    expect(t.expense).toBe(2200.4);
    expect(t.balance).toBe(6799.6);
  });

  it('não mistura meses nos indicadores mensais', () => {
    const nov = calcTotals(filterByMonth(data, '2026-11'));
    expect(nov.income).toBe(5000);
    expect(nov.expense).toBe(1200.4);
    expect(nov.savings).toBe(3799.6);
    expect(nov.savingsRate).toBeCloseTo(75.992, 3);
  });

  it('taxa de economia é null sem receitas', () => {
    expect(calcTotals([tx({ amount: 10, date: '2026-12-01' })]).savingsRate).toBeNull();
  });

  it('variação percentual', () => {
    expect(percentChange(150, 100)).toBe(50);
    expect(percentChange(10, 0)).toBeNull();
  });

  it('despesas por categoria ordenadas com participação', () => {
    const cats = totalsByCategory(filterByMonth(data, '2026-11'));
    expect(cats[0].category).toBe('moradia');
    expect(cats[1]).toMatchObject({ category: 'alimentacao', total: 0.3, count: 2 });
  });

  it('série mensal preenche meses vazios', () => {
    const s = monthlySeries(data, '2026-12', 3);
    expect(s.map((p) => p.key)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(s[0].count).toBe(0);
  });

  it('projeção usa apenas meses completos', () => {
    const p = projectSavings(data, '2026-12', '2026-12');
    expect(p?.basedOnMonths).toBe(1);
    expect(p?.averageMonthlySavings).toBe(3799.6);
    expect(p?.monthsAhead).toBe(1);
    expect(projectSavings(data.filter((t) => t.date >= '2026-12-01'), '2026-12', '2026-12')).toBeNull();
  });

  it('metas e cartões', () => {
    expect(goalProgress({ currentAmount: 2500, targetAmount: 10000 })).toBe(25);
    expect(goalProgress({ currentAmount: 12000, targetAmount: 10000 })).toBe(100);
    expect(availableLimit({ limit: 5000, usedLimit: 1234.56 })).toBe(3765.44);
    const plan = goalPlan(
      { id: 'g', name: 'x', targetAmount: 1000, currentAmount: 400, deadline: '2027-06-12', createdAt: '', updatedAt: '' },
      '2026-12-12',
    );
    expect(plan.status).toBe('on-track');
    expect(plan.monthlyNeeded).toBe(100);
  });
});

describe('formatação pt-BR', () => {
  it('moeda e data', () => {
    expect(formatBRL(1250)).toBe('R$ 1.250,00');
    expect(formatDate('2026-12-05')).toBe('05/12/2026');
  });
  it('interpreta valores digitados', () => {
    expect(parseMoneyInput('1.250,50')).toBe(1250.5);
    expect(parseMoneyInput('1250.5')).toBe(1250.5);
    expect(parseMoneyInput('R$ 30')).toBe(30);
    expect(parseMoneyInput('1.250')).toBe(1250);
    expect(parseMoneyInput('abc')).toBeNull();
    expect(parseMoneyInput('-10')).toBe(-10);
  });
});
