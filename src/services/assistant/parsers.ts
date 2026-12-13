/**
 * Extração de entidades de mensagens em português: valores, períodos, categorias,
 * formas de pagamento e datas. Tudo opera sobre texto normalizado (minúsculo, sem acentos).
 */
import type { CategoryId, ISODate, PaymentMethod } from '@/domain/types';
import { CATEGORIES } from '@/domain/categories';
import {
  addDays,
  addMonthsToKey,
  endOfMonth,
  MONTH_NAMES,
  monthKey,
  monthLabel,
  parseISODate,
  startOfMonth,
  toISODate,
} from '@/utils/date';
import { parseMoneyInput } from '@/utils/format';

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[“”"'`´!¡¿;]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/* ---------- Valores ---------- */

const NUMBER = String.raw`\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?`;
const AMOUNT_RE = new RegExp(String.raw`(r\$\s*)?(${NUMBER})\s*(mil\b|k\b)?\s*(reais|real|conto|pila)?`, 'g');
const NOT_MONEY_SUFFIX = /^\s*(dias?|mes(es)?|anos?|semanas?|%|x\b|vezes|parcelas?|h\b|horas?|\/)/;

export interface AmountMatch {
  value: number;
  raw: string;
  index: number;
}

/** Encontra valores monetários. Ignora números de períodos ("30 dias"), datas e percentuais. */
export function extractAmounts(text: string): AmountMatch[] {
  const t = normalize(text);
  const out: AmountMatch[] = [];
  for (const m of t.matchAll(AMOUNT_RE)) {
    const [raw, currency, num, multiplier, unit] = m;
    const index = m.index ?? 0;
    const after = t.slice(index + raw.length);
    const before = t.slice(Math.max(0, index - 1), index);
    if (!currency && !unit && !multiplier && NOT_MONEY_SUFFIX.test(after)) continue;
    if (before === '/' || /^\/\d/.test(t.slice(index + num.length))) continue; // parte de data 05/12
    if (!currency && !unit && !multiplier && /^(dia|ultimos?|proximos?)\s*$/.test(t.slice(Math.max(0, index - 9), index).trim().split(' ').pop() ?? '')) continue;
    let value = parseMoneyInput(num);
    if (value === null) continue;
    if (multiplier) value *= 1000;
    if (value <= 0) continue;
    out.push({ value: Math.round(value * 100) / 100, raw: raw.trim(), index });
  }
  return out;
}

export function extractAmount(text: string): number | null {
  const matches = extractAmounts(text);
  if (matches.length === 0) return null;
  // Prefere o valor com indicação explícita de moeda.
  const explicit = matches.find((m) => /r\$|reais|real|mil|k\b/.test(m.raw));
  return (explicit ?? matches[0]).value;
}

/* ---------- Períodos ---------- */

export interface Period {
  start: ISODate;
  end: ISODate;
  /** Texto para usar na resposta: "neste mês", "nos últimos 30 dias"... */
  label: string;
  /** Presente quando o período é exatamente um mês do calendário. */
  monthKey?: string;
  explicit: boolean;
}

export function currentMonthPeriod(today: ISODate): Period {
  const key = monthKey(today);
  return { start: startOfMonth(key), end: endOfMonth(key), label: 'neste mês', monthKey: key, explicit: false };
}

export function monthPeriod(key: string, today: ISODate, explicit = true): Period {
  const current = monthKey(today);
  const label =
    key === current ? 'neste mês' : key === addMonthsToKey(current, -1) ? 'no mês passado' : `em ${monthLabel(key)}`;
  return { start: startOfMonth(key), end: endOfMonth(key), label, monthKey: key, explicit };
}

const MONTHS_NORMALIZED = MONTH_NAMES.map((m) => normalize(m));

/** Detecta um nome de mês e devolve a chave AAAA-MM (mês futuro = ano anterior, salvo ano explícito). */
export function extractMonthKey(text: string, today: ISODate): string | null {
  const t = normalize(text);
  const re = new RegExp(String.raw`\b(${MONTHS_NORMALIZED.join('|')})\b(?:\s*(?:de|\/)?\s*(\d{4}))?`);
  const m = t.match(re);
  if (!m) return null;
  const month = MONTHS_NORMALIZED.indexOf(m[1]) + 1;
  const [cy, cm] = monthKey(today).split('-').map(Number);
  const year = m[2] ? Number(m[2]) : month > cm ? cy - 1 : cy;
  return `${year}-${String(month).padStart(2, '0')}`;
}

/** Interpreta expressões de período. Sem menção explícita, usa o mês corrente. */
export function extractPeriod(text: string, today: ISODate): Period {
  const t = normalize(text);
  const current = monthKey(today);
  const year = today.slice(0, 4);

  const lastDays = t.match(/\bultim[oa]s?\s+(\d{1,3})\s+dias?\b/);
  if (lastDays) {
    const n = Math.max(1, Number(lastDays[1]));
    return { start: addDays(today, -(n - 1)), end: today, label: `nos últimos ${n} dias`, explicit: true };
  }
  const lastMonths = t.match(/\bultim[oa]s?\s+(\d{1,2})\s+mes(es)?\b/);
  if (lastMonths) {
    const n = Math.max(1, Number(lastMonths[1]));
    return {
      start: startOfMonth(addMonthsToKey(current, -(n - 1))),
      end: today,
      label: `nos últimos ${n} meses`,
      explicit: true,
    };
  }
  if (/\b(ultima semana|ultimos sete dias)\b/.test(t)) {
    return { start: addDays(today, -6), end: today, label: 'nos últimos 7 dias', explicit: true };
  }
  if (/\bsemana passada\b/.test(t)) {
    const d = parseISODate(today);
    const dow = (d.getDay() + 6) % 7; // segunda = 0
    const thisMonday = addDays(today, -dow);
    return { start: addDays(thisMonday, -7), end: addDays(thisMonday, -1), label: 'na semana passada', explicit: true };
  }
  if (/\b(esta|essa|nesta|nessa) semana\b/.test(t)) {
    const d = parseISODate(today);
    const dow = (d.getDay() + 6) % 7;
    return { start: addDays(today, -dow), end: today, label: 'nesta semana', explicit: true };
  }
  if (/\banteontem\b/.test(t)) {
    const d = addDays(today, -2);
    return { start: d, end: d, label: 'anteontem', explicit: true };
  }
  if (/\bontem\b/.test(t)) {
    const d = addDays(today, -1);
    return { start: d, end: d, label: 'ontem', explicit: true };
  }
  if (/\bhoje\b/.test(t)) return { start: today, end: today, label: 'hoje', explicit: true };
  if (/\b(mes passado|mes anterior|ultimo mes)\b/.test(t)) return monthPeriod(addMonthsToKey(current, -1), today);
  if (/\bano passado\b/.test(t)) {
    const y = Number(year) - 1;
    return { start: `${y}-01-01`, end: `${y}-12-31`, label: `em ${y}`, explicit: true };
  }
  if (/\b(este|esse|neste|nesse|deste|desse) ano\b|\bno ano\b/.test(t)) {
    return { start: `${year}-01-01`, end: today, label: `em ${year}`, explicit: true };
  }
  const month = extractMonthKey(t, today);
  if (month) return monthPeriod(month, today);
  if (/\b(este|esse|neste|nesse|deste|desse) mes\b|\bmes atual\b|\bdo mes\b|\bno mes\b/.test(t)) {
    return { ...currentMonthPeriod(today), explicit: true };
  }
  return currentMonthPeriod(today);
}

/* ---------- Categorias ---------- */

const CATEGORY_KEYWORDS: Record<CategoryId, string[]> = {
  alimentacao: [
    'alimentacao', 'comida', 'mercado', 'supermercado', 'ifood', 'delivery', 'restaurante', 'lanche', 'lanchonete',
    'almoco', 'almocei', 'jantar', 'jantei', 'cafe', 'cafeteria', 'padaria', 'feira', 'pizza', 'hamburguer', 'acougue',
    'hortifruti', 'sorvete', 'marmita', 'refeicao',
  ],
  transporte: [
    'transporte', 'uber', 'taxi', 'gasolina', 'combustivel', 'etanol', 'onibus', 'metro', 'estacionamento', 'pedagio',
    'corrida', 'passagem de onibus', 'mecanico', 'oficina', 'ipva', 'bilhete unico', 'trem',
  ],
  moradia: [
    'moradia', 'aluguel', 'condominio', 'luz', 'energia', 'conta de agua', 'agua', 'gas', 'internet', 'iptu', 'reforma',
    'diarista', 'faxina',
  ],
  saude: [
    'saude', 'farmacia', 'remedio', 'remedios', 'medico', 'consulta', 'exame', 'academia', 'dentista', 'plano de saude',
    'hospital', 'terapia', 'psicologo',
  ],
  educacao: ['educacao', 'curso', 'faculdade', 'escola', 'livro', 'livros', 'mensalidade escolar', 'aula', 'material escolar', 'ingles', 'pos-graduacao'],
  lazer: [
    'lazer', 'cinema', 'show', 'bar', 'balada', 'passeio', 'netflix', 'spotify', 'streaming', 'jogo', 'game', 'festa',
    'ingresso', 'teatro', 'viagem', 'hotel', 'cerveja',
  ],
  tecnologia: ['tecnologia', 'celular', 'notebook', 'computador', 'fone', 'eletronico', 'eletronicos', 'software', 'plano de celular', 'tablet', 'monitor'],
  compras: ['compras', 'roupa', 'roupas', 'sapato', 'tenis', 'presente', 'shopping', 'loja', 'perfume', 'maquiagem', 'calcado', 'calcados'],
  salario: ['salario', 'holerite', 'pagamento do trabalho', 'adiantamento', 'decimo terceiro', '13o'],
  investimentos: ['investimento', 'investimentos', 'dividendos', 'rendimento', 'rendimentos', 'cdb', 'tesouro', 'acoes', 'aporte', 'renda fixa'],
  outros: ['outros', 'freelance', 'freela', 'pix recebido', 'reembolso'],
};

function hasWord(text: string, word: string): boolean {
  return new RegExp(String.raw`(^|[^a-z0-9])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(text);
}

/** Infere a categoria a partir de palavras-chave. A palavra mais longa encontrada vence. */
export function extractCategory(text: string): CategoryId | null {
  const t = normalize(text);
  let best: { id: CategoryId; len: number } | null = null;
  for (const [id, words] of Object.entries(CATEGORY_KEYWORDS) as Array<[CategoryId, string[]]>) {
    for (const w of words) {
      if (hasWord(t, w) && (!best || w.length > best.len)) best = { id, len: w.length };
    }
  }
  return best?.id ?? null;
}

export function categoryLabel(id: CategoryId): string {
  return CATEGORIES[id].label;
}

/* ---------- Forma de pagamento ---------- */

export function extractPaymentMethod(text: string): PaymentMethod | null {
  const t = normalize(text);
  if (/\bpix\b/.test(t)) return 'pix';
  if (/\b(debito)\b/.test(t)) return 'debito';
  if (/\b(credito|cartao|parcelad[oa])\b/.test(t)) return 'credito';
  if (/\b(dinheiro|especie)\b/.test(t)) return 'dinheiro';
  if (/\bboleto\b/.test(t)) return 'boleto';
  if (/\b(transferencia|ted|doc)\b/.test(t)) return 'transferencia';
  return null;
}

/* ---------- Data de um lançamento ---------- */

/** Data mencionada para um lançamento ("ontem", "dia 5", "05/12"). Padrão: hoje. */
export function extractTransactionDate(text: string, today: ISODate): ISODate {
  const t = normalize(text);
  if (/\banteontem\b/.test(t)) return addDays(today, -2);
  if (/\bontem\b/.test(t)) return addDays(today, -1);
  const full = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (full) {
    const day = Number(full[1]);
    const month = Number(full[2]);
    let year = full[3] ? Number(full[3]) : Number(today.slice(0, 4));
    if (year < 100) year += 2000;
    const d = new Date(year, month - 1, day);
    if (d.getMonth() === month - 1 && d.getDate() === day) {
      const iso = toISODate(d);
      // Sem ano explícito e data no futuro: assume o ano anterior.
      if (!full[3] && iso > today) return toISODate(new Date(year - 1, month - 1, day));
      return iso;
    }
  }
  const dayOnly = t.match(/\bdia\s+(\d{1,2})\b/);
  if (dayOnly) {
    const day = Number(dayOnly[1]);
    const key = monthKey(today);
    const [y, m] = key.split('-').map(Number);
    const candidate = new Date(y, m - 1, day);
    if (candidate.getDate() === day) {
      const iso = toISODate(candidate);
      if (iso <= today) return iso;
      const prev = new Date(y, m - 2, day);
      if (prev.getDate() === day) return toISODate(prev);
    }
  }
  return today;
}

/* ---------- Descrição de um lançamento ---------- */

const STRIP_PATTERNS: RegExp[] = [
  /\b(eu\s+)?(gastei|paguei|comprei|recebi|ganhei|registr[ea]r?|registra|adicion[ea]r?|adiciona|lanc[ea]r?|lanca|anot[ea]r?|anota|caiu|entrou|foram|foi|tive (um )?gasto de|tive uma despesa de)\b/gi,
  /\b(uma\s+)?(despesa|receita|gasto|entrada)\s+de\b/gi,
  /r\$\s*[\d.,]+(\s*(mil|k))?/gi,
  /\b\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?\b|\b\d+(?:[.,]\d{1,2})?\b\s*(mil|k)?/gi,
  /\b(reais|real|conto|pila)\b/gi,
  /\b(hoje|ontem|anteontem|agora)\b/gi,
  /\bdia\s+\d{1,2}\b/gi,
  /\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/gi,
  /\b(no|na|pelo|pela|com|em|via)\s+(pix|d[ée]bito|cr[ée]dito|cart[ãa]o( de cr[ée]dito| de d[ée]bito)?|dinheiro|boleto|transfer[êe]ncia)\b/gi,
  /\b(parcelad[oa])\b/gi,
];

const EDGE_WORDS = /^(?:(?:no|na|nos|nas|num|numa|em|de|do|da|dos|das|com|pra|para|pro|o|a|os|as|um|uma|e|por|que|meu|minha)\s+)+|(?:\s+(?:no|na|em|de|do|da|com|pra|para|e|por|o|a))+$/i;

export function extractDescription(original: string, fallback: string): string {
  let s = ` ${original} `;
  for (const p of STRIP_PATTERNS) s = s.replace(p, ' ');
  s = s.replace(/[.,!?:;]+/g, ' ').replace(/\s+/g, ' ').trim();
  let prev = '';
  while (prev !== s) {
    prev = s;
    s = s.replace(EDGE_WORDS, '').trim();
  }
  if (s.length < 2) return fallback;
  if (s.length > 60) s = s.slice(0, 60).trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
