import { parseISODate } from './date';

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const brlCompact = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
});
const percentFmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 0 });
const numberFmt = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** R$ 1.250,00 — com espaço normal, mais previsível em textos e testes. */
export function formatBRL(value: number): string {
  return brl.format(value).replace(/ /g, ' ');
}

export function formatBRLCompact(value: number): string {
  return brlCompact.format(value).replace(/ /g, ' ');
}

export function formatPercent(value: number): string {
  return `${percentFmt.format(value)}%`;
}

/** Número com 2 casas sem símbolo (para preencher inputs de valor). */
export function formatMoneyInput(value: number): string {
  return numberFmt.format(value);
}

/** DD/MM/AAAA */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

const weekdayFmt = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });

export function formatLongDate(iso: string): string {
  return weekdayFmt.format(parseISODate(iso));
}

/**
 * Converte texto digitado em valor numérico.
 * Aceita: "1.250,50", "1250,5", "1250.50", "R$ 30", "30". Retorna null se inválido.
 */
export function parseMoneyInput(raw: string): number | null {
  let s = raw.replace(/r\$/gi, '').replace(/\s/g, '');
  if (!s) return null;
  const negative = s.startsWith('-');
  if (negative) s = s.slice(1);
  if (!/^[\d.,]+$/.test(s)) return null;

  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > -1 && lastDot > -1) {
    // O separador que aparece por último é o decimal.
    s = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (lastComma > -1) {
    s = (s.match(/,/g)?.length ?? 0) > 1 ? s.replace(/,/g, '') : s.replace(',', '.');
  } else if (lastDot > -1) {
    // "1.250" (milhar) vs "12.5" (decimal): 3 dígitos após o último ponto = milhar.
    const parts = s.split('.');
    const isThousands = parts.length > 2 || parts[parts.length - 1].length === 3;
    if (isThousands) s = s.replace(/\./g, '');
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  const rounded = Math.round(n * 100) / 100;
  return negative ? -rounded : rounded;
}
