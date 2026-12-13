/**
 * Motor local do FinanSmart Assistant.
 * Interpreta a mensagem (intenção + entidades) e responde APENAS com números calculados
 * a partir das transações, metas e cartões registrados. Quando faltam dados, diz isso.
 */
import type { CategoryId } from '@/domain/types';
import { CATEGORIES } from '@/domain/categories';
import {
  availableLimit,
  calcTotals,
  completedMonthsWithData,
  filterByMonth,
  filterByRange,
  goalPlan,
  goalProgress,
  limitUsage,
  percentChange,
  projectSavings,
  roundMoney,
  sumAmounts,
  totalsByCategory,
} from '@/lib/finance';
import { buildInsights } from '@/lib/insights';
import { addMonthsToKey, diffInMonths, endOfMonth, monthKey, monthLabel, startOfMonth } from '@/utils/date';
import { formatBRL, formatDate, formatPercent } from '@/utils/format';
import { classifyIntent } from './intents';
import {
  categoryLabel,
  extractAmount,
  extractCategory,
  extractDescription,
  extractMonthKey,
  extractPaymentMethod,
  extractPeriod,
  extractTransactionDate,
  normalize,
  type Period,
} from './parsers';
import type { AssistantContext, AssistantReply, IntentId, ReplyBlock } from './types';

type Reply = Omit<AssistantReply, 'source' | 'intent'>;

const brl = formatBRL;
const pct = formatPercent;

export const DEFAULT_SUGGESTIONS = [
  'Quanto gastei este mês?',
  'Qual categoria está consumindo mais dinheiro?',
  'Quanto consegui economizar nos últimos 30 dias?',
  'Se eu continuar gastando assim, quanto vou economizar até dezembro?',
  'Me ajude a economizar R$ 500 por mês.',
  'Quais despesas posso reduzir?',
];

const EDU_NOTE = 'Sugestões educativas: não constituem aconselhamento financeiro profissional.';

/* ---------- utilidades ---------- */

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function signed(ch: number) {
  return `${ch >= 0 ? '+' : ''}${pct(ch)}`;
}

function noTransactions(): Reply {
  return {
    text:
      'Ainda não há transações registradas, então não tenho dados para calcular isso.\n\nRegistre receitas e despesas na página **Transações** ou aqui mesmo no chat, por exemplo: "gastei 45 reais no mercado hoje".',
    actions: [{ label: 'Ir para Transações', to: '/transacoes' }],
    suggestions: ['Recebi 3500 de salário hoje', 'Gastei 45 no mercado ontem'],
  };
}

function isPartialCurrentMonth(period: Period, today: string) {
  return period.monthKey === monthKey(today) && today < period.end;
}

function periodNote(period: Period, today: string) {
  return isPartialCurrentMonth(period, today) ? ` (até ${formatDate(today)})` : '';
}

function rangeText(period: Period) {
  return `${formatDate(period.start)} a ${formatDate(period.end)}`;
}

function categoryBars(items: ReturnType<typeof totalsByCategory>, limit = 5, title?: string): ReplyBlock {
  return {
    kind: 'bars',
    title,
    items: items.slice(0, limit).map((c) => ({
      label: categoryLabel(c.category),
      value: c.total,
      display: brl(c.total),
      hint: pct(c.share),
    })),
  };
}

/** Mesmo intervalo de dias (1..dia de hoje) no mês anterior — comparação justa com mês em andamento. */
function samePeriodPreviousMonth(today: string) {
  const prevKey = addMonthsToKey(monthKey(today), -1);
  const day = Number(today.slice(8, 10));
  const endDay = Math.min(day, Number(endOfMonth(prevKey).slice(8)));
  return { key: prevKey, day, range: { start: startOfMonth(prevKey), end: `${prevKey}-${String(endDay).padStart(2, '0')}` } };
}

/** Gasto mensal de referência por categoria: média dos meses completos (até 3) ou, na falta, o mês atual. */
function monthlyBaseline(ctx: AssistantContext) {
  const current = monthKey(ctx.today);
  const history = completedMonthsWithData(ctx.transactions, current, 3);
  if (history.length > 0) {
    const keys = new Set(history.map((h) => h.key));
    const tx = ctx.transactions.filter((t) => keys.has(monthKey(t.date)));
    const byCat = totalsByCategory(tx).map((c) => ({ ...c, total: roundMoney(c.total / history.length) }));
    const avgSavings = roundMoney(sumAmounts(history.map((h) => h.savings)) / history.length);
    return { byCat, months: history.length, avgSavings, source: 'history' as const };
  }
  const cur = filterByMonth(ctx.transactions, current);
  return { byCat: totalsByCategory(cur), months: 1, avgSavings: calcTotals(cur).savings, source: 'current' as const };
}

type Baseline = ReturnType<typeof monthlyBaseline>;

function baselineLabel(base: Baseline) {
  if (base.source === 'current') return 'no mês atual (ainda não há meses completos de histórico)';
  return base.months === 1 ? 'no último mês completo' : `na média dos últimos ${base.months} meses completos`;
}

const REDUCIBLE: Partial<Record<CategoryId, { rate: number; tip: string }>> = {
  lazer: { rate: 0.3, tip: 'defina um teto semanal para saídas e revise assinaturas que você pouco usa' },
  compras: { rate: 0.35, tip: 'espere 48 horas antes de compras não planejadas e mantenha uma lista do que realmente precisa' },
  alimentacao: { rate: 0.15, tip: 'troque parte dos deliveries e refeições fora por comida feita em casa e vá ao mercado com lista' },
  transporte: { rate: 0.15, tip: 'agrupe deslocamentos e compare corridas por aplicativo com transporte público' },
  tecnologia: { rate: 0.25, tip: 'revise planos de celular e assinaturas digitais e adie upgrades não essenciais' },
  outros: { rate: 0.2, tip: 'investigue os gastos sem categoria clara, que costumam esconder excessos' },
  saude: { rate: 0.05, tip: 'compare preços de medicamentos e prefira genéricos quando o médico permitir' },
  moradia: { rate: 0.05, tip: 'reduza o consumo de energia e renegocie internet e outros serviços fixos' },
};

function reductionPlan(ctx: AssistantContext) {
  const base = monthlyBaseline(ctx);
  const options = base.byCat
    .flatMap((c) => {
      const r = REDUCIBLE[c.category];
      if (!r) return [];
      return [{ category: c.category, monthly: c.total, cut: roundMoney(c.total * r.rate), rate: r.rate, tip: r.tip }];
    })
    .filter((o) => o.cut >= 10)
    .sort((a, b) => b.cut - a.cut);
  return { base, options };
}

/* ---------- handlers ---------- */

function handleRegister(message: string, ctx: AssistantContext): Reply {
  const t = normalize(message);
  const amount = extractAmount(message);
  if (amount === null) {
    return { text: 'Não identifiquei o valor. Tente algo como "gastei 45,90 no mercado hoje".' };
  }
  const type = /\b(recebi|ganhei|caiu|entrou|receita|salario|renda)\b/.test(t) ? 'income' : 'expense';
  let category = extractCategory(message);
  if (category && !CATEGORIES[category].types.includes(type)) category = null;
  if (!category) category = 'outros';
  const date = extractTransactionDate(message, ctx.today);
  const paymentMethod = extractPaymentMethod(message) ?? (type === 'income' ? 'transferencia' : 'pix');
  const description = extractDescription(message, CATEGORIES[category].label);

  return {
    text: `Entendi! Confira os dados antes de salvar a ${type === 'income' ? 'receita' : 'despesa'}:`,
    draft: { type, amount, category, date, paymentMethod, description },
  };
}

function handleSpending(message: string, ctx: AssistantContext): Reply {
  const period = extractPeriod(message, ctx.today);
  const tx = filterByRange(ctx.transactions, period);
  const totals = calcTotals(tx);
  if (totals.expense === 0) {
    return {
      text: `Não encontrei despesas registradas ${period.label} (${rangeText(period)}).`,
      suggestions: ['Quanto gastei no mês passado?', 'Gastei 45 no mercado hoje'],
    };
  }
  const cats = totalsByCategory(tx);
  const count = tx.filter((t) => t.type === 'expense').length;
  let text = `Você gastou **${brl(totals.expense)}** ${period.label}${periodNote(period, ctx.today)}, em ${count} ${count === 1 ? 'lançamento' : 'lançamentos'}.`;
  if (cats[0]) text += `\n\nA maior fatia foi **${categoryLabel(cats[0].category)}**, com ${brl(cats[0].total)} (${pct(cats[0].share)} do total).`;

  if (period.monthKey) {
    if (isPartialCurrentMonth(period, ctx.today)) {
      const prev = samePeriodPreviousMonth(ctx.today);
      const prevTotals = calcTotals(filterByRange(ctx.transactions, prev.range));
      const ch = percentChange(totals.expense, prevTotals.expense);
      if (ch !== null) {
        text += `\n\nNo mesmo período de ${monthLabel(prev.key)} (até o dia ${prev.day}), você tinha gastado ${brl(prevTotals.expense)}, uma variação de **${signed(ch)}**.`;
      }
    } else {
      const prevKey = addMonthsToKey(period.monthKey, -1);
      const prev = calcTotals(filterByMonth(ctx.transactions, prevKey));
      const ch = percentChange(totals.expense, prev.expense);
      if (ch !== null) text += `\n\nEm relação a ${monthLabel(prevKey)} (${brl(prev.expense)}), a variação foi de **${signed(ch)}**.`;
    }
  }
  return {
    text,
    blocks: [categoryBars(cats, 5, 'Despesas por categoria')],
    suggestions: ['Quais despesas posso reduzir?', 'Qual foi minha maior despesa este mês?'],
  };
}

function handleIncome(message: string, ctx: AssistantContext): Reply {
  const period = extractPeriod(message, ctx.today);
  const tx = filterByRange(ctx.transactions, period).filter((t) => t.type === 'income');
  if (tx.length === 0) {
    return { text: `Não encontrei receitas registradas ${period.label} (${rangeText(period)}).` };
  }
  const total = sumAmounts(tx.map((t) => t.amount));
  const byCat = totalsByCategory(tx, 'income');
  return {
    text: `Suas receitas ${period.label}${periodNote(period, ctx.today)} somam **${brl(total)}**, em ${tx.length} ${tx.length === 1 ? 'entrada' : 'entradas'}.`,
    blocks: byCat.length > 1 ? [categoryBars(byCat, 5, 'Receitas por categoria')] : undefined,
    suggestions: ['Quanto consegui economizar este mês?', 'Qual é meu saldo?'],
  };
}

function handleBalance(ctx: AssistantContext): Reply {
  const all = calcTotals(ctx.transactions);
  const key = monthKey(ctx.today);
  const month = calcTotals(filterByMonth(ctx.transactions, key));
  return {
    text: `Seu saldo calculado é **${brl(all.balance)}**: todas as receitas (${brl(all.income)}) menos todas as despesas (${brl(all.expense)}) registradas no app.\n\nNeste mês, o resultado até agora é **${brl(month.savings)}**.\n\nEsse valor considera apenas os lançamentos registrados. O FinanSmart não tem conexão com bancos.`,
    blocks: [
      {
        kind: 'stats',
        items: [
          { label: 'Saldo total', value: brl(all.balance), tone: all.balance >= 0 ? 'income' : 'expense' },
          { label: `Resultado de ${monthLabel(key, 'short')}`, value: brl(month.savings), tone: month.savings >= 0 ? 'income' : 'expense' },
        ],
      },
    ],
  };
}

function handleSavings(message: string, ctx: AssistantContext): Reply {
  const period = extractPeriod(message, ctx.today);
  const totals = calcTotals(filterByRange(ctx.transactions, period));
  if (totals.count === 0) {
    return { text: `Não há lançamentos ${period.label} (${rangeText(period)}) para calcular a economia.` };
  }
  let text: string;
  const when = `${capitalize(period.label)}${periodNote(period, ctx.today)}`;
  if (totals.income === 0) {
    text = `Não há receitas registradas ${period.label}, então não é possível calcular a taxa de economia. As despesas do período somam ${brl(totals.expense)}.`;
  } else if (totals.savings >= 0) {
    const rate = totals.savingsRate ?? 0;
    text = `${when} você economizou **${brl(totals.savings)}**, ou seja, **${pct(rate)}** das suas receitas.`;
    text += rate >= 20
      ? '\n\nÉ uma taxa saudável. Uma referência comum é guardar pelo menos 20% da renda.'
      : '\n\nUma referência comum é guardar ao menos 20% da renda. Posso sugerir onde ajustar, se quiser.';
  } else {
    text = `${when} suas despesas superaram as receitas em **${brl(Math.abs(totals.savings))}**. Não houve economia no período.`;
  }
  return {
    text,
    blocks: [
      {
        kind: 'stats',
        items: [
          { label: 'Receitas', value: brl(totals.income), tone: 'income' },
          { label: 'Despesas', value: brl(totals.expense), tone: 'expense' },
          {
            label: 'Economia',
            value: brl(totals.savings),
            tone: totals.savings >= 0 ? 'accent' : 'expense',
            hint: totals.savingsRate !== null ? `${pct(totals.savingsRate)} da renda` : undefined,
          },
        ],
      },
    ],
    suggestions: ['Quais despesas posso reduzir?', 'Se eu continuar gastando assim, quanto vou economizar até dezembro?'],
  };
}

function handleTopCategory(message: string, ctx: AssistantContext): Reply {
  const period = extractPeriod(message, ctx.today);
  const cats = totalsByCategory(filterByRange(ctx.transactions, period));
  if (cats.length === 0) return { text: `Não encontrei despesas ${period.label} para comparar categorias.` };
  const [top, second] = cats;
  let text = `A categoria que mais consome seu dinheiro ${period.label}${periodNote(period, ctx.today)} é **${categoryLabel(top.category)}**: ${brl(top.total)}, ou **${pct(top.share)}** das despesas.`;
  if (second) text += `\n\nEm seguida vem ${categoryLabel(second.category)}, com ${brl(second.total)} (${pct(second.share)}).`;
  if (CATEGORIES[top.category].essential) {
    text += `\n\n${categoryLabel(top.category)} é um gasto essencial. Vale olhar também as categorias flexíveis, onde costuma ser mais fácil cortar.`;
  }
  return {
    text,
    blocks: [categoryBars(cats, 6, 'Ranking de categorias')],
    suggestions: [`Quanto gastei com ${categoryLabel(top.category).toLowerCase()} no mês passado?`, 'Quais despesas posso reduzir?'],
  };
}

function handleCategorySpending(message: string, ctx: AssistantContext): Reply {
  const category = extractCategory(message);
  if (!category) return handleSpending(message, ctx);
  const period = extractPeriod(message, ctx.today);
  const tx = filterByRange(ctx.transactions, period).filter((t) => t.type === 'expense');
  const ofCat = tx.filter((t) => t.category === category);
  const label = categoryLabel(category);
  if (ofCat.length === 0) {
    return { text: `Não encontrei despesas de **${label}** ${period.label} (${rangeText(period)}).` };
  }
  const total = sumAmounts(ofCat.map((t) => t.amount));
  const all = sumAmounts(tx.map((t) => t.amount));
  const biggest = [...ofCat].sort((a, b) => b.amount - a.amount)[0];
  let text = `Com **${label}** você gastou **${brl(total)}** ${period.label}${periodNote(period, ctx.today)}, em ${ofCat.length} ${ofCat.length === 1 ? 'lançamento' : 'lançamentos'}. Isso representa ${pct((total / all) * 100)} das despesas do período.`;
  text += `\n\nO maior lançamento foi "${biggest.description}", de ${brl(biggest.amount)}, em ${formatDate(biggest.date)}.`;

  const history = completedMonthsWithData(ctx.transactions, monthKey(ctx.today), 3);
  if (period.monthKey && history.length > 0) {
    const keys = new Set(history.map((h) => h.key));
    const histTotal = sumAmounts(
      ctx.transactions
        .filter((t) => t.type === 'expense' && t.category === category && keys.has(monthKey(t.date)))
        .map((t) => t.amount),
    );
    const avg = roundMoney(histTotal / history.length);
    if (avg > 0) text += `\n\nSua média mensal nessa categoria nos últimos ${history.length} meses completos é de ${brl(avg)}.`;
  }
  return { text, suggestions: ['Qual categoria está consumindo mais dinheiro?', 'Quais despesas posso reduzir?'] };
}

function handleLargest(message: string, ctx: AssistantContext): Reply {
  const period = extractPeriod(message, ctx.today);
  const top = filterByRange(ctx.transactions, period)
    .filter((t) => t.type === 'expense')
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);
  if (top.length === 0) return { text: `Não encontrei despesas ${period.label}.` };
  const lines = top.map(
    (t, i) => `- ${i + 1}. **${t.description}**: ${brl(t.amount)} (${categoryLabel(t.category)}, ${formatDate(t.date)})`,
  );
  return { text: `Suas maiores despesas ${period.label}${periodNote(period, ctx.today)}:\n\n${lines.join('\n')}` };
}

function handleCompare(message: string, ctx: AssistantContext): Reply {
  const current = monthKey(ctx.today);
  const aKey = extractMonthKey(message, ctx.today) ?? current;
  const bKey = addMonthsToKey(aKey, -1);
  let aTx = filterByMonth(ctx.transactions, aKey);
  let bTx = filterByMonth(ctx.transactions, bKey);
  let scope = '';
  if (aKey === current) {
    const prev = samePeriodPreviousMonth(ctx.today);
    aTx = filterByRange(ctx.transactions, { start: startOfMonth(aKey), end: ctx.today });
    bTx = filterByRange(ctx.transactions, prev.range);
    scope = ` (do dia 1 ao dia ${prev.day} de cada mês, para uma comparação justa)`;
  }
  const a = calcTotals(aTx);
  const b = calcTotals(bTx);
  if (a.count === 0 && b.count === 0) {
    return { text: `Não há lançamentos em ${monthLabel(aKey)} nem em ${monthLabel(bKey)} para comparar.` };
  }
  const delta = (x: number, y: number) => {
    const ch = percentChange(x, y);
    return ch === null ? 'sem base de comparação' : signed(ch);
  };
  const aCats = new Map(totalsByCategory(aTx).map((c) => [c.category, c.total]));
  const bCats = new Map(totalsByCategory(bTx).map((c) => [c.category, c.total]));
  const diffs = [...new Set<CategoryId>([...aCats.keys(), ...bCats.keys()])]
    .map((c) => ({ c, diff: roundMoney((aCats.get(c) ?? 0) - (bCats.get(c) ?? 0)) }))
    .sort((x, y) => y.diff - x.diff);
  const up = diffs.filter((d) => d.diff > 0).slice(0, 2);
  const down = diffs.filter((d) => d.diff < 0).reverse().slice(0, 2);

  let text = `Comparando **${monthLabel(aKey)}** com **${monthLabel(bKey)}**${scope}:\n\n- Receitas: ${brl(a.income)} contra ${brl(b.income)} (${delta(a.income, b.income)})\n- Despesas: ${brl(a.expense)} contra ${brl(b.expense)} (${delta(a.expense, b.expense)})\n- Economia: ${brl(a.savings)} contra ${brl(b.savings)}`;
  if (up.length) text += `\n\nMaiores aumentos: ${up.map((d) => `${categoryLabel(d.c)} (+${brl(d.diff)})`).join(', ')}.`;
  if (down.length) text += `\nMaiores reduções: ${down.map((d) => `${categoryLabel(d.c)} (−${brl(Math.abs(d.diff))})`).join(', ')}.`;
  return { text, actions: [{ label: 'Ver relatórios', to: '/relatorios' }] };
}

function handleProjection(message: string, ctx: AssistantContext): Reply {
  const current = monthKey(ctx.today);
  const named = extractMonthKey(message, ctx.today);
  let target = `${ctx.today.slice(0, 4)}-12`;
  if (named) target = named < current ? addMonthsToKey(named, 12) : named;
  const proj = projectSavings(ctx.transactions, current, target);
  if (!proj) {
    return {
      text: 'Para projetar sua economia preciso de pelo menos **um mês completo** de lançamentos. Por enquanto só há dados do mês corrente, que ainda não terminou. Assim que o mês fechar, consigo calcular a tendência.',
    };
  }
  const months = proj.monthsAhead;
  const curMonth = calcTotals(filterByMonth(ctx.transactions, current));
  let text = `Considerando a média dos últimos **${proj.basedOnMonths} ${proj.basedOnMonths === 1 ? 'mês completo' : 'meses completos'}** (receitas de ${brl(proj.averageMonthlyIncome)} e despesas de ${brl(proj.averageMonthlyExpense)}), você economiza em média **${brl(proj.averageMonthlySavings)} por mês**.`;
  if (proj.averageMonthlySavings <= 0) {
    text += `\n\nNesse ritmo **não haverá economia** até ${monthLabel(target)}: as despesas estão consumindo toda a renda. Quer que eu aponte onde cortar?`;
  } else if (months === 1) {
    text += `\n\nComo ${monthLabel(target)} é o mês atual, a tendência é fechar o mês com cerca de **${brl(proj.averageMonthlySavings)}** guardados. Até agora o resultado do mês está em ${brl(curMonth.savings)}.`;
  } else {
    text += `\n\nSe mantiver esse ritmo, de ${monthLabel(current)} até ${monthLabel(target)} (${months} meses) você deve acumular cerca de **${brl(proj.projectedTotal)}**. No mês atual, o resultado até agora é ${brl(curMonth.savings)}.`;
  }
  text += '\n\nÉ uma estimativa baseada no seu histórico, não uma garantia: gastos e receitas futuros podem variar.';
  return {
    text,
    blocks: [
      {
        kind: 'stats',
        items: [
          {
            label: 'Economia média/mês',
            value: brl(proj.averageMonthlySavings),
            tone: proj.averageMonthlySavings >= 0 ? 'accent' : 'expense',
          },
          {
            label: `Projeção até ${monthLabel(target, 'short')}`,
            value: brl(Math.max(0, proj.projectedTotal)),
            tone: 'income',
          },
        ],
      },
    ],
    suggestions: ['Me ajude a economizar R$ 500 por mês.', 'Como estão minhas metas?'],
  };
}

function handleSavingsPlan(message: string, ctx: AssistantContext): Reply {
  const target = extractAmount(message);
  if (target === null) return handleReduce(ctx);
  const { base, options } = reductionPlan(ctx);
  let text = `Meta: guardar **${brl(target)} por mês**.\n\nHoje você economiza **${brl(base.avgSavings)}** por mês ${baselineLabel(base)}.`;

  if (base.avgSavings >= target) {
    text += `\n\nVocê **já atinge** essa meta no ritmo atual! Para não depender de força de vontade:\n- Programe uma transferência automática de ${brl(target)} no dia em que recebe.\n- Separe esse valor numa conta própria para objetivos.\n- Crie uma meta no app para acompanhar o progresso.`;
    return { text: `${text}\n\n${EDU_NOTE}`, actions: [{ label: 'Criar uma meta', to: '/metas' }] };
  }

  const gap = roundMoney(target - Math.max(0, base.avgSavings));
  text += ` Faltam **${brl(gap)} por mês** para chegar lá. Um plano possível, com base nos seus gastos:`;
  let covered = 0;
  const chosen: typeof options = [];
  for (const o of options) {
    if (covered >= gap) break;
    chosen.push(o);
    covered = roundMoney(covered + o.cut);
  }
  if (chosen.length === 0) {
    text += '\n\nNão encontrei despesas flexíveis suficientes para sugerir cortes. Nesse caso, vale buscar renda extra ou rever gastos fixos, como moradia e assinaturas.';
    return { text };
  }
  text +=
    '\n\n' +
    chosen
      .map(
        (o) =>
          `- **${categoryLabel(o.category)}**: reduzir ${pct(o.rate * 100)} (de ${brl(o.monthly)} para ${brl(roundMoney(o.monthly - o.cut))}) libera **${brl(o.cut)}**. Dica: ${o.tip}.`,
      )
      .join('\n');
  text +=
    covered >= gap
      ? `\n\nCom esses ajustes você libera cerca de **${brl(covered)}/mês**, o suficiente para a meta.`
      : `\n\nMesmo com esses ajustes você libera ${brl(covered)}/mês, ainda **${brl(roundMoney(gap - covered))}** abaixo da meta. Considere começar com um valor intermediário ou buscar uma renda extra.`;
  text += `\n\n${EDU_NOTE}`;
  return {
    text,
    blocks: [
      {
        kind: 'bars',
        title: 'Economia sugerida por categoria',
        items: chosen.map((o) => ({ label: categoryLabel(o.category), value: o.cut, display: brl(o.cut) })),
      },
    ],
    actions: [{ label: 'Criar uma meta', to: '/metas' }],
  };
}

function parseHorizonMonths(t: string, today: string): number | null {
  const m = t.match(/\b(\d{1,2})\s+mes(es)?\b/);
  if (m) return Number(m[1]);
  const y = t.match(/\b(\d{1,2})\s+anos?\b/);
  if (y) return Number(y[1]) * 12;
  if (/\bum ano\b/.test(t)) return 12;
  if (/\bdois anos\b/.test(t)) return 24;
  const current = monthKey(today);
  if (/\b(fim|final) do ano\b/.test(t)) return diffInMonths(current, `${today.slice(0, 4)}-12`) + 1;
  const named = extractMonthKey(t, today);
  if (named) {
    const target = named < current ? addMonthsToKey(named, 12) : named;
    return diffInMonths(current, target) + 1;
  }
  return null;
}

function handleGoalPlan(message: string, ctx: AssistantContext): Reply {
  const amount = extractAmount(message);
  const months = parseHorizonMonths(normalize(message), ctx.today);
  if (amount === null || !months || months <= 0) return handleSavingsPlan(message, ctx);
  const monthly = roundMoney(amount / months);
  let text = `Para juntar **${brl(amount)}** em **${months} ${months === 1 ? 'mês' : 'meses'}**, você precisa guardar **${brl(monthly)} por mês**.`;
  if (ctx.transactions.length > 0) {
    const base = monthlyBaseline(ctx);
    text += `\n\nHoje você economiza ${brl(base.avgSavings)} por mês ${baselineLabel(base)}.`;
    if (base.avgSavings >= monthly) text += ' **É uma meta viável** no seu ritmo atual. 🎯';
    else if (base.avgSavings > 0)
      text += ` Faltam ${brl(roundMoney(monthly - base.avgSavings))}/mês. Dá para chegar lá ajustando alguns gastos ou estendendo o prazo para cerca de ${Math.ceil(amount / base.avgSavings)} meses.`;
    else text += ' No momento suas despesas consomem toda a renda, então o primeiro passo é abrir espaço no orçamento.';
  }
  text += '\n\nPara acompanhar, cadastre essa meta na página **Metas**.';
  return { text, actions: [{ label: 'Criar meta', to: '/metas' }], suggestions: ['Quais despesas posso reduzir?'] };
}

function handleReduce(ctx: AssistantContext): Reply {
  const { base, options } = reductionPlan(ctx);
  if (options.length === 0) {
    return { text: 'Não encontrei despesas flexíveis relevantes no seu histórico. Seus gastos parecem concentrados em itens essenciais.' };
  }
  const top = options.slice(0, 4);
  const total = sumAmounts(top.map((o) => o.cut));
  let text = `Analisei seus gastos ${baselineLabel(base)}. Estas são as despesas com maior potencial de redução:\n\n`;
  text += top
    .map((o) => `- **${categoryLabel(o.category)}** (${brl(o.monthly)}/mês): cortar ${pct(o.rate * 100)} libera cerca de ${brl(o.cut)}. ${capitalize(o.tip)}.`)
    .join('\n');

  const delivery = filterByMonth(ctx.transactions, monthKey(ctx.today)).filter(
    (t) => t.type === 'expense' && /delivery|ifood|restaurante|lanche/i.test(t.description),
  );
  if (delivery.length >= 4) {
    text += `\n\nVocê fez **${delivery.length} pedidos de delivery ou refeições fora** neste mês, somando ${brl(sumAmounts(delivery.map((d) => d.amount)))}.`;
  }
  text += `\n\nJuntando essas sugestões, a economia potencial é de **${brl(total)} por mês**.\n\n${EDU_NOTE}`;
  return {
    text,
    blocks: [
      {
        kind: 'bars',
        title: 'Potencial de economia mensal',
        items: top.map((o) => ({ label: categoryLabel(o.category), value: o.cut, display: brl(o.cut) })),
      },
    ],
    suggestions: ['Me ajude a economizar R$ 500 por mês.', 'Qual categoria está consumindo mais dinheiro?'],
  };
}

function handleGoals(ctx: AssistantContext): Reply {
  if (ctx.goals.length === 0) {
    return {
      text: 'Você ainda não cadastrou metas. Que tal começar por uma **reserva de emergência**? Uma referência comum é guardar de 3 a 6 meses do custo de vida.',
      actions: [{ label: 'Criar meta', to: '/metas' }],
    };
  }
  const lines = ctx.goals.map((g) => {
    const plan = goalPlan(g, ctx.today);
    let extra: string;
    if (plan.status === 'done') extra = 'concluída! 🎉';
    else if (plan.status === 'overdue') extra = `prazo vencido, faltam ${brl(plan.remaining)}`;
    else if (plan.status === 'no-deadline') extra = `faltam ${brl(plan.remaining)}, sem prazo definido`;
    else extra = `faltam ${brl(plan.remaining)}; guardar ${brl(plan.monthlyNeeded ?? 0)}/mês até ${formatDate(g.deadline ?? '')}`;
    return `- **${g.name}**: ${pct(goalProgress(g))} (${brl(g.currentAmount)} de ${brl(g.targetAmount)}), ${extra}`;
  });
  const needed = sumAmounts(ctx.goals.map((g) => goalPlan(g, ctx.today).monthlyNeeded ?? 0));
  let text = `Suas metas:\n\n${lines.join('\n')}`;
  if (needed > 0) {
    text += `\n\nPara cumprir todos os prazos você precisaria guardar **${brl(needed)}/mês**.`;
    if (ctx.transactions.length > 0) {
      const base = monthlyBaseline(ctx);
      text +=
        base.avgSavings >= needed
          ? ` Sua economia média (${brl(base.avgSavings)}) cobre esse valor. 👏`
          : ` Sua economia média é ${brl(base.avgSavings)}, então talvez valha priorizar uma meta por vez ou ajustar os prazos.`;
    }
  }
  return {
    text,
    blocks: [
      {
        kind: 'bars',
        title: 'Progresso das metas',
        items: ctx.goals.map((g) => ({ label: g.name, value: goalProgress(g), display: pct(goalProgress(g)) })),
      },
    ],
    actions: [{ label: 'Abrir metas', to: '/metas' }],
  };
}

function handleCards(ctx: AssistantContext): Reply {
  if (ctx.cards.length === 0) {
    return { text: 'Você ainda não cadastrou cartões.', actions: [{ label: 'Cadastrar cartão', to: '/cartoes' }] };
  }
  const lines = ctx.cards.map((c) => {
    const usage = limitUsage(c);
    return `- **${c.name}**: ${brl(c.usedLimit)} usados de ${brl(c.limit)} (${pct(usage)}), **${brl(availableLimit(c))} disponíveis**. Fecha dia ${c.closingDay}, vence dia ${c.dueDay}.${usage >= 80 ? ' ⚠️' : ''}`;
  });
  const totalLimit = sumAmounts(ctx.cards.map((c) => c.limit));
  const totalUsed = sumAmounts(ctx.cards.map((c) => c.usedLimit));
  let text = `Seus cartões:\n\n${lines.join('\n')}\n\nNo total, ${brl(totalUsed)} de ${brl(totalLimit)} estão comprometidos (${pct((totalUsed / totalLimit) * 100)}).`;
  if (ctx.cards.some((c) => limitUsage(c) >= 80)) {
    text += '\n\nUsar mais de 80% do limite é um sinal de alerta. Evite parcelar novas compras e priorize pagar a fatura inteira, porque o rotativo tem juros muito altos.';
  }
  return { text, actions: [{ label: 'Gerenciar cartões', to: '/cartoes' }] };
}

function handleSummary(ctx: AssistantContext): Reply {
  const key = monthKey(ctx.today);
  const monthTx = filterByMonth(ctx.transactions, key);
  const m = calcTotals(monthTx);
  const cats = totalsByCategory(monthTx);
  const insights = buildInsights(ctx).filter((i) => i.level !== 'info').slice(0, 3);
  let text = `Resumo de **${monthLabel(key)}** (até ${formatDate(ctx.today)}):\n\n- Receitas: **${brl(m.income)}**\n- Despesas: **${brl(m.expense)}**\n- Resultado: **${brl(m.savings)}**${m.savingsRate !== null ? ` (taxa de economia de ${pct(m.savingsRate)})` : ''}`;
  if (cats[0]) text += `\n- Maior categoria: ${categoryLabel(cats[0].category)} (${brl(cats[0].total)})`;
  if (insights.length) text += `\n\nPontos de atenção:\n${insights.map((i) => `- **${i.title}**: ${i.message}`).join('\n')}`;
  return { text, suggestions: ['Quais despesas posso reduzir?', 'Compare este mês com o mês passado'] };
}

const CONCEPTS: Array<{ match: RegExp; build: (ctx: AssistantContext) => string }> = [
  {
    match: /taxa de economia|taxa de poupanca/,
    build: (ctx) => {
      const m = calcTotals(filterByMonth(ctx.transactions, monthKey(ctx.today)));
      return `**Taxa de economia** é a parcela da renda que você consegue guardar:\n\n**(Receitas − Despesas) ÷ Receitas × 100**\n\nExemplo: se você recebe R$ 5.000 e gasta R$ 4.000, economiza R$ 1.000, ou seja, 20%.${m.savingsRate !== null ? `\n\nA sua neste mês está em **${pct(m.savingsRate)}**.` : ''}`;
    },
  },
  {
    match: /reserva de emergencia|reserva/,
    build: (ctx) => {
      const base = monthlyBaseline(ctx);
      const monthlyCost = sumAmounts(base.byCat.filter((c) => c.category !== 'investimentos').map((c) => c.total));
      return `**Reserva de emergência** é um dinheiro guardado para imprevistos, como desemprego, saúde ou consertos. Ele fica num lugar seguro e de resgate rápido.\n\nUma referência comum é juntar de **3 a 6 meses** do custo de vida.${monthlyCost > 0 ? `\n\nPelos seus registros, seu custo mensal é de cerca de ${brl(monthlyCost)}, então a reserva ficaria entre **${brl(monthlyCost * 3)}** e **${brl(monthlyCost * 6)}**.` : ''}`;
    },
  },
  {
    match: /50.?30.?20/,
    build: () =>
      'A **regra 50/30/20** é um jeito simples de dividir a renda:\n\n- **50%** para necessidades (moradia, alimentação básica, transporte, saúde)\n- **30%** para desejos (lazer, compras, restaurantes)\n- **20%** para objetivos e investimentos\n\nÉ um ponto de partida, não uma regra rígida. Ajuste à sua realidade.',
  },
  {
    match: /limite/,
    build: () =>
      '**Limite disponível** é quanto ainda dá para usar no cartão: **Limite total − Limite utilizado**. Manter o uso bem abaixo do total ajuda a ter folga para imprevistos.',
  },
  {
    match: /rotativo|juros/,
    build: () =>
      'O **rotativo do cartão** acontece quando você paga menos que o total da fatura: o restante vira dívida com juros entre os mais altos do mercado. A recomendação geral é sempre pagar a fatura inteira.',
  },
  {
    match: /saldo/,
    build: () =>
      '**Saldo**, no FinanSmart, é a soma de todas as receitas registradas menos a soma de todas as despesas: **Saldo = Receitas − Despesas**. Ele reflete apenas o que você lançou no app.',
  },
  {
    match: /orcamento/,
    build: () =>
      '**Orçamento** é o planejamento de quanto você pretende gastar em cada categoria no mês. Comparar o planejado com o realizado mostra onde ajustar.',
  },
  {
    match: /economia/,
    build: () =>
      '**Economia mensal** é o que sobra no mês: **Receitas do período − Despesas do período**. Quando é negativa, você gastou mais do que recebeu.',
  },
];

function handleExplain(message: string, ctx: AssistantContext): Reply {
  const t = normalize(message);
  const concept = CONCEPTS.find((c) => c.match.test(t));
  if (!concept) {
    return {
      text: 'Posso explicar conceitos como **taxa de economia**, **saldo**, **reserva de emergência**, **regra 50/30/20**, **limite disponível**, **rotativo do cartão** e **orçamento**. Sobre qual deles você quer saber?',
      suggestions: ['O que é taxa de economia?', 'O que é reserva de emergência?', 'Explique a regra 50/30/20'],
    };
  }
  return { text: concept.build(ctx), suggestions: ['O que é reserva de emergência?', 'Explique a regra 50/30/20'] };
}

function handleGreeting(ctx: AssistantContext): Reply {
  const name = ctx.userName ? `, ${ctx.userName}` : '';
  return {
    text: `Olá${name}! Sou o **FinanSmart Assistant**. Posso analisar seus gastos, calcular sua economia, projetar o futuro e registrar transações a partir de uma mensagem. Como posso ajudar?`,
    suggestions: DEFAULT_SUGGESTIONS.slice(0, 4),
  };
}

function handleHelp(): Reply {
  return {
    text: 'Veja o que eu consigo fazer com os seus dados:\n\n- **Consultar**: "Quanto gastei este mês?", "Quanto recebi em novembro?", "Qual meu saldo?"\n- **Analisar**: "Qual categoria está consumindo mais dinheiro?", "Compare este mês com o mês passado"\n- **Planejar**: "Me ajude a economizar R$ 500 por mês", "Quero juntar 5 mil em 10 meses"\n- **Projetar**: "Se eu continuar gastando assim, quanto vou economizar até dezembro?"\n- **Registrar**: "Gastei 45,90 no mercado ontem", "Recebi 1200 de freelance no pix"\n- **Aprender**: "O que é reserva de emergência?"',
    suggestions: DEFAULT_SUGGESTIONS.slice(0, 4),
  };
}

function handleFallback(): Reply {
  return {
    text: 'Desculpe, não entendi essa pergunta. No modo demonstrativo eu reconheço perguntas sobre gastos, receitas, economia, categorias, metas, cartões e projeções. Experimente uma das sugestões abaixo ou digite "ajuda".',
    suggestions: DEFAULT_SUGGESTIONS.slice(0, 4),
  };
}

const NEEDS_TRANSACTIONS = new Set<IntentId>([
  'spending_total', 'income_total', 'balance', 'savings', 'top_category', 'category_spending',
  'largest_expense', 'compare_periods', 'projection', 'savings_plan', 'reduce_expenses', 'financial_summary',
]);

/** Ponto de entrada do motor local. Determinístico: mesma pergunta + mesmos dados = mesma resposta. */
export function answer(message: string, ctx: AssistantContext): AssistantReply {
  const intent = classifyIntent(message);
  let reply: Reply;
  if (NEEDS_TRANSACTIONS.has(intent) && ctx.transactions.length === 0) {
    reply = noTransactions();
  } else {
    switch (intent) {
      case 'register_transaction': reply = handleRegister(message, ctx); break;
      case 'spending_total': reply = handleSpending(message, ctx); break;
      case 'income_total': reply = handleIncome(message, ctx); break;
      case 'balance': reply = handleBalance(ctx); break;
      case 'savings': reply = handleSavings(message, ctx); break;
      case 'top_category': reply = handleTopCategory(message, ctx); break;
      case 'category_spending': reply = handleCategorySpending(message, ctx); break;
      case 'largest_expense': reply = handleLargest(message, ctx); break;
      case 'compare_periods': reply = handleCompare(message, ctx); break;
      case 'projection': reply = handleProjection(message, ctx); break;
      case 'savings_plan': reply = handleSavingsPlan(message, ctx); break;
      case 'goal_plan': reply = handleGoalPlan(message, ctx); break;
      case 'reduce_expenses': reply = handleReduce(ctx); break;
      case 'goals_status': reply = handleGoals(ctx); break;
      case 'cards_status': reply = handleCards(ctx); break;
      case 'financial_summary': reply = handleSummary(ctx); break;
      case 'explain_concept': reply = handleExplain(message, ctx); break;
      case 'greeting': reply = handleGreeting(ctx); break;
      case 'help': reply = handleHelp(); break;
      case 'thanks': reply = { text: 'Por nada! Se precisar, é só perguntar. 💜' }; break;
      default: reply = handleFallback();
    }
  }
  return { ...reply, intent, source: 'local' };
}

/** Frases curtas para o card "Resumo do assistente" do dashboard. */
export function dashboardBrief(ctx: AssistantContext): string[] {
  if (ctx.transactions.length === 0) return ['Registre suas primeiras transações para eu começar a analisar seus hábitos.'];
  const key = monthKey(ctx.today);
  const monthTx = filterByMonth(ctx.transactions, key);
  const m = calcTotals(monthTx);
  const cats = totalsByCategory(monthTx);
  const monthName = monthLabel(key).split(' ')[0];
  const lines: string[] = [];
  if (m.count > 0) {
    lines.push(
      m.savings >= 0
        ? `Até agora você guardou ${brl(m.savings)} em ${monthName}${m.savingsRate !== null ? ` (${pct(m.savingsRate)} da renda)` : ''}.`
        : `Em ${monthName}, as despesas superam as receitas em ${brl(Math.abs(m.savings))}.`,
    );
  }
  if (cats[0]) lines.push(`${categoryLabel(cats[0].category)} lidera seus gastos do mês, com ${pct(cats[0].share)} do total.`);
  const proj = projectSavings(ctx.transactions, key, `${ctx.today.slice(0, 4)}-12`);
  if (proj && proj.averageMonthlySavings > 0) {
    lines.push(
      `Sua economia média é de ${brl(proj.averageMonthlySavings)}/mês ${proj.basedOnMonths === 1 ? 'no último mês completo' : `nos últimos ${proj.basedOnMonths} meses completos`}.`,
    );
  }
  return lines.length ? lines : ['Sem lançamentos neste mês ainda.'];
}
