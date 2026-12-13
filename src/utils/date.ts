import type { ISODate } from '@/domain/types';

const pad = (n: number) => String(n).padStart(2, '0');

/** Converte um Date para `AAAA-MM-DD` usando o horário local. */
export function toISODate(date: Date): ISODate {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Interpreta `AAAA-MM-DD` como data local (evita o deslocamento de fuso do `new Date(str)`). */
export function parseISODate(iso: ISODate): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = parseISODate(value);
  return toISODate(d) === value;
}

export function todayISO(now: Date = new Date()): ISODate {
  return toISODate(now);
}

/** Chave de mês `AAAA-MM`. */
export function monthKey(date: ISODate | Date): string {
  const iso = typeof date === 'string' ? date : toISODate(date);
  return iso.slice(0, 7);
}

export function addDays(iso: ISODate, days: number): ISODate {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** Soma meses a uma chave `AAAA-MM`. */
export function addMonthsToKey(key: string, months: number): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + months, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function startOfMonth(key: string): ISODate {
  return `${key}-01`;
}

export function endOfMonth(key: string): ISODate {
  const [y, m] = key.split('-').map(Number);
  return toISODate(new Date(y, m, 0));
}

export function daysInMonth(key: string): number {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export function diffInDays(from: ISODate, to: ISODate): number {
  const ms = parseISODate(to).getTime() - parseISODate(from).getTime();
  return Math.round(ms / 86_400_000);
}

/** Meses inteiros entre duas chaves `AAAA-MM` (to - from). */
export function diffInMonths(fromKey: string, toKey: string): number {
  const [fy, fm] = fromKey.split('-').map(Number);
  const [ty, tm] = toKey.split('-').map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

export const MONTH_NAMES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

export function monthLabel(key: string, style: 'long' | 'short' = 'long'): string {
  const [y, m] = key.split('-').map(Number);
  const name = MONTH_NAMES[m - 1];
  if (style === 'short') return `${name.slice(0, 3)}/${String(y).slice(2)}`;
  return `${name} de ${y}`;
}
