import { describe, expect, it } from 'vitest';
import { answer } from '@/services/assistant/engine';
import { classifyIntent } from '@/services/assistant/intents';
import { extractAmount, extractCategory, extractDescription, extractPeriod, extractTransactionDate } from '@/services/assistant/parsers';
import type { AssistantContext } from '@/services/assistant/types';
import { tx } from './helpers';

const TODAY = '2026-12-12';

describe('classificação de intenções', () => {
  const cases: Array<[string, string]> = [
    ['Quanto gastei este mês?', 'spending_total'],
    ['Qual categoria está consumindo mais dinheiro?', 'top_category'],
    ['Quanto consegui economizar nos últimos 30 dias?', 'savings'],
    ['Se eu continuar gastando assim, quanto vou economizar até dezembro?', 'projection'],
    ['Me ajude a economizar R$ 500 por mês.', 'savings_plan'],
    ['Quais despesas posso reduzir?', 'reduce_expenses'],
    ['gastei 45 reais no mercado ontem', 'register_transaction'],
    ['Recebi 1200 de freelance no pix', 'register_transaction'],
    ['Quanto gastei com alimentação em novembro?', 'category_spending'],
    ['O que é taxa de economia?', 'explain_concept'],
    ['Quero juntar 5 mil em 10 meses', 'goal_plan'],
    ['Como estão minhas metas?', 'goals_status'],
    ['Como estão meus cartões?', 'cards_status'],
    ['Compare este mês com o mês passado', 'compare_periods'],
    ['Qual foi minha maior despesa?', 'largest_expense'],
    ['Qual é meu saldo?', 'balance'],
    ['Quanto recebi em novembro?', 'income_total'],
    ['oi', 'greeting'],
    ['xyzzy', 'fallback'],
  ];
  it.each(cases)('%s → %s', (msg, intent) => {
    expect(classifyIntent(msg)).toBe(intent);
  });
});

describe('extração de entidades', () => {
  it('valores', () => {
    expect(extractAmount('gastei R$ 1.250,90 no mercado')).toBe(1250.9);
    expect(extractAmount('economizar 500 por mês')).toBe(500);
    expect(extractAmount('juntar 5 mil em 10 meses')).toBe(5000);
    expect(extractAmount('nos últimos 30 dias')).toBeNull();
    expect(extractAmount('dia 5 paguei 80 de luz')).toBe(80);
  });
  it('períodos', () => {
    expect(extractPeriod('últimos 30 dias', TODAY)).toMatchObject({ start: '2026-11-13', end: TODAY });
    expect(extractPeriod('mês passado', TODAY)).toMatchObject({ monthKey: '2026-11' });
    expect(extractPeriod('em março', TODAY)).toMatchObject({ monthKey: '2026-03' });
    expect(extractPeriod('quanto gastei', TODAY)).toMatchObject({ monthKey: '2026-12', explicit: false });
  });
  it('categorias e descrição', () => {
    expect(extractCategory('almoço no restaurante')).toBe('alimentacao');
    expect(extractCategory('corrida de uber')).toBe('transporte');
    expect(extractCategory('barato')).toBeNull();
    expect(extractDescription('gastei 45 reais no mercado ontem', 'Outros')).toBe('Mercado');
    expect(extractDescription('paguei 230,50 da conta de luz no pix', 'Outros')).toBe('Conta de luz');
  });
  it('datas de lançamento', () => {
    expect(extractTransactionDate('ontem', TODAY)).toBe('2026-12-11');
    expect(extractTransactionDate('dia 5', TODAY)).toBe('2026-12-05');
    expect(extractTransactionDate('dia 20', TODAY)).toBe('2026-11-20');
    expect(extractTransactionDate('em 03/11', TODAY)).toBe('2026-11-03');
  });
});

describe('respostas usam somente os dados registrados', () => {
  const ctx: AssistantContext = {
    today: TODAY,
    goals: [],
    cards: [],
    transactions: [
      tx({ type: 'income', amount: 6000, date: '2026-11-05', category: 'salario' }),
      tx({ amount: 2000, date: '2026-11-08', category: 'moradia' }),
      tx({ amount: 800, date: '2026-11-15', category: 'lazer' }),
      tx({ type: 'income', amount: 6000, date: '2026-12-05', category: 'salario' }),
      tx({ amount: 2000, date: '2026-12-08', category: 'moradia' }),
      tx({ amount: 450.5, date: '2026-12-10', category: 'alimentacao' }),
    ],
  };

  it('gasto do mês', () => {
    const r = answer('Quanto gastei este mês?', ctx);
    expect(r.text).toContain('R$ 2.450,50');
    expect(r.source).toBe('local');
  });

  it('economia dos últimos 30 dias', () => {
    // 13/11 a 12/12: +6000 -800 (15/11) -2000 -450,50
    const r = answer('Quanto consegui economizar nos últimos 30 dias?', ctx);
    expect(r.text).toContain('R$ 2.749,50');
  });

  it('projeção usa a média dos meses completos', () => {
    const r = answer('Se eu continuar gastando assim, quanto vou economizar até dezembro?', ctx);
    expect(r.text).toContain('R$ 3.200,00');
  });

  it('plano de economia propõe cortes reais', () => {
    const r = answer('Me ajude a economizar R$ 5000 por mês', ctx);
    expect(r.text).toContain('Lazer');
  });

  it('sem dados, não inventa', () => {
    const r = answer('Quanto gastei este mês?', { ...ctx, transactions: [] });
    expect(r.text).toMatch(/não há transações/i);
  });

  it('registro gera rascunho que exige confirmação', () => {
    const r = answer('gastei 45,90 no mercado ontem no débito', ctx);
    expect(r.draft).toMatchObject({
      type: 'expense',
      amount: 45.9,
      category: 'alimentacao',
      date: '2026-12-11',
      paymentMethod: 'debito',
      description: 'Mercado',
    });
  });
});
