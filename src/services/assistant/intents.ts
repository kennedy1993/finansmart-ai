import type { IntentId } from './types';
import { extractAmount, extractCategory, normalize } from './parsers';

const QUESTION = /\b(quanto|quantos|quanta|qual|quais|como|quando|onde|sera|posso|devo|consigo)\b|\?/;

interface Rule {
  intent: IntentId;
  test: (t: string, raw: string) => boolean;
}

/**
 * Regras avaliadas em ordem de prioridade. A primeira que casar define a intenção.
 * A ordem resolve ambiguidades, ex.: "o que é saldo?" é explicação, não consulta de saldo.
 */
const RULES: Rule[] = [
  {
    intent: 'explain_concept',
    test: (t) =>
      /\b(o que (e|sao|significa|seria)|que e (uma?|o|a)|explique|explica|me explica|como (funciona|calcula|se calcula)|defina|definicao|conceito)\b/.test(t) &&
      !/\b(voce|vc)\b/.test(t),
  },
  {
    intent: 'register_transaction',
    test: (t, raw) =>
      /\b(gastei|paguei|comprei|recebi|ganhei|registr[ea]r?|registra|adicion[ea]r?|adiciona|lanc[ea]r?|lanca|anot[ea]r?|anota|caiu|entrou)\b/.test(t) &&
      extractAmount(raw) !== null &&
      !QUESTION.test(t),
  },
  {
    intent: 'goal_plan',
    test: (t, raw) =>
      /\b(juntar|guardar|economizar|poupar|acumular|atingir|chegar a|chegar em)\b/.test(t) &&
      extractAmount(raw) !== null &&
      /\b(em|ate|dentro de|daqui a)\s+(\d{1,2}\s+mes|\d{1,2}\s+ano|um ano|dois anos|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|o fim do ano|o final do ano)/.test(t),
  },
  {
    intent: 'savings_plan',
    test: (t, raw) =>
      /\b(economizar|guardar|poupar|juntar|sobrar)\b/.test(t) && extractAmount(raw) !== null,
  },
  {
    // Passado ("quanto economizei / consegui economizar") é consulta, não pedido de corte.
    intent: 'savings',
    test: (t) =>
      /\b(economizei|poupei|guardei|sobrou|consegui (economizar|guardar|poupar|juntar)|taxa de economia)\b/.test(t),
  },
  {
    intent: 'projection',
    test: (t) =>
      /\b(se eu continuar|continuar (gastando|assim|nesse ritmo|neste ritmo)|nesse ritmo|neste ritmo|projec|previs|vou (economizar|guardar|juntar|ter)|quanto (vou|terei|consigo) (economizar|guardar|juntar|ter)|ate (o )?(fim|final) do ano|ate dezembro)/.test(t),
  },
  {
    intent: 'reduce_expenses',
    test: (t) =>
      /\b(reduzir|cortar|cortes?|diminuir|enxugar|economizar|poupar|gastando demais|gastar menos|excesso|exager|desnecessari|onde (posso|devo) economizar|dicas? de economia)\b/.test(t),
  },
  {
    intent: 'largest_expense',
    test: (t) => /\b(maior(es)?|mais caras?|mais altas?)\s+(despesas?|compras?|gastos?|contas?)\b/.test(t) && !/\bcategoria/.test(t),
  },
  {
    intent: 'top_category',
    test: (t) =>
      /\bcategorias?\b.*\b(mais|maior|principal)\b|\b(mais|maior)\b.*\bcategorias?\b|\bonde (eu )?(mais )?(gasto|gastei|estou gastando|to gastando)\b|\bconsumindo mais\b|\bpara onde (vai|esta indo|foi) (o )?(meu )?dinheiro\b|\bgastos? por categoria\b/.test(t),
  },
  {
    intent: 'compare_periods',
    test: (t) =>
      /\b(compar\w*|evolu\w*|em relacao|versus|vs|diferenca entre|melhorei|melhorou|piorei|piorou|aumentou|aumentaram|diminuiu|diminuiram|subiu|subiram|caiu|cairam)\b/.test(t),
  },
  {
    intent: 'goals_status',
    test: (t) => /\b(metas?|objetivos?|sonhos?)\b/.test(t),
  },
  {
    intent: 'cards_status',
    test: (t) => /\b(cartao|cartoes|limite|limites|fatura|faturas)\b/.test(t),
  },
  {
    intent: 'savings',
    test: (t) => /\b(economizei|economia|poupei|guardei|sobrou|sobra|taxa de economia|consegui guardar|consegui economizar)\b/.test(t),
  },
  {
    intent: 'category_spending',
    test: (t, raw) => extractCategory(raw) !== null && /\b(gast|despes|pague|paguei|custou|custo)/.test(t),
  },
  {
    intent: 'income_total',
    test: (t) => /\b(recebi|ganhei|receitas?|renda|rendimentos|entradas?|faturei|entrou)\b/.test(t),
  },
  {
    intent: 'spending_total',
    test: (t) => /\b(gastei|gastos?|despesas?|gastamos|saidas?|paguei|desembolsei)\b/.test(t),
  },
  {
    intent: 'balance',
    test: (t) => /\b(saldo|quanto (eu )?tenho|dinheiro disponivel|quanto sobra|resultado)\b/.test(t),
  },
  {
    intent: 'financial_summary',
    test: (t) =>
      /\b(resumo|panorama|visao geral|situacao|diagnostico|analise|analisar|como (estao|esta|vao|vai|anda|andam) (as )?(minhas? )?(financas|contas|vida financeira|dinheiro))\b/.test(t),
  },
  {
    intent: 'help',
    test: (t) => /\b(ajuda|socorro|o que (voce|vc) (faz|pode|sabe)|como (voce|vc) funciona|comandos|exemplos?)\b/.test(t),
  },
  {
    intent: 'greeting',
    test: (t) => /^(oi+|ola|bom dia|boa tarde|boa noite|e ai|eai|hey|opa|salve|hello|hi)\b/.test(t),
  },
  {
    intent: 'thanks',
    test: (t) => /\b(obrigad[oa]|valeu|brigad[oa]|agradeco|show de bola|perfeito)\b/.test(t),
  },
];

export function classifyIntent(message: string): IntentId {
  const t = normalize(message);
  if (!t) return 'help';
  for (const rule of RULES) if (rule.test(t, message)) return rule.intent;
  return 'fallback';
}
