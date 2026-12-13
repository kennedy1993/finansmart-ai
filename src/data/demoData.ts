/**
 * Dados FICTÍCIOS para o modo demonstração.
 * Gerados relativos à data atual para que dashboard e relatórios sempre tenham histórico.
 * Todos os registros recebem `isDemo: true` e podem ser removidos em Configurações.
 */
import type { CategoryId, CreditCardInput, GoalInput, PaymentMethod, TransactionInput, TransactionType } from '@/domain/types';
import { addMonthsToKey, daysInMonth, monthKey, toISODate, todayISO } from '@/utils/date';

/** PRNG determinístico (mulberry32) para que a demonstração seja sempre igual. */
function createRandom(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Recurring {
  description: string;
  type: TransactionType;
  category: CategoryId;
  paymentMethod: PaymentMethod;
  day: number;
  base: number;
  /** Variação relativa máxima (0.1 = ±10%). */
  variation?: number;
}

const MONTHLY: Recurring[] = [
  { description: 'Salário', type: 'income', category: 'salario', paymentMethod: 'transferencia', day: 5, base: 7800 },
  { description: 'Aluguel', type: 'expense', category: 'moradia', paymentMethod: 'boleto', day: 8, base: 2100 },
  { description: 'Condomínio', type: 'expense', category: 'moradia', paymentMethod: 'boleto', day: 10, base: 480 },
  { description: 'Conta de energia', type: 'expense', category: 'moradia', paymentMethod: 'pix', day: 15, base: 210, variation: 0.2 },
  { description: 'Internet fibra', type: 'expense', category: 'moradia', paymentMethod: 'credito', day: 12, base: 119.9 },
  { description: 'Academia', type: 'expense', category: 'saude', paymentMethod: 'credito', day: 3, base: 129.9 },
  { description: 'Curso de inglês', type: 'expense', category: 'educacao', paymentMethod: 'credito', day: 6, base: 289 },
  { description: 'Streaming de vídeo', type: 'expense', category: 'lazer', paymentMethod: 'credito', day: 18, base: 55.9 },
  { description: 'Plano de celular', type: 'expense', category: 'tecnologia', paymentMethod: 'debito', day: 20, base: 59.9 },
];

interface Variable {
  description: string[];
  category: CategoryId;
  paymentMethod: PaymentMethod[];
  perMonth: [number, number];
  range: [number, number];
}

const VARIABLE: Variable[] = [
  { description: ['Supermercado', 'Feira', 'Hortifrúti', 'Padaria'], category: 'alimentacao', paymentMethod: ['debito', 'credito', 'pix'], perMonth: [6, 8], range: [30, 240] },
  { description: ['Delivery de comida', 'Restaurante', 'Almoço no trabalho', 'Cafeteria'], category: 'alimentacao', paymentMethod: ['credito', 'pix'], perMonth: [5, 8], range: [20, 110] },
  { description: ['Combustível', 'Corrida por aplicativo', 'Estacionamento', 'Recarga transporte público'], category: 'transporte', paymentMethod: ['credito', 'pix', 'debito'], perMonth: [5, 8], range: [15, 220] },
  { description: ['Cinema', 'Show', 'Bar com amigos', 'Passeio de fim de semana'], category: 'lazer', paymentMethod: ['credito', 'pix'], perMonth: [2, 4], range: [40, 260] },
  { description: ['Farmácia', 'Consulta médica'], category: 'saude', paymentMethod: ['debito', 'pix'], perMonth: [1, 2], range: [30, 280] },
  { description: ['Roupas', 'Presente', 'Itens para casa', 'Calçados'], category: 'compras', paymentMethod: ['credito'], perMonth: [1, 3], range: [60, 420] },
];

const pick = <T,>(arr: T[], r: () => number) => arr[Math.floor(r() * arr.length)];
const between = (min: number, max: number, r: () => number) => min + r() * (max - min);
const money = (n: number) => Math.round(n * 100) / 100;

export function buildDemoTransactions(today = todayISO(), months = 6): TransactionInput[] {
  const r = createRandom(20261212);
  const currentKey = monthKey(today);
  const result: TransactionInput[] = [];

  for (let offset = months - 1; offset >= 0; offset--) {
    const key = addMonthsToKey(currentKey, -offset);
    const lastDay = daysInMonth(key);
    const [y, m] = key.split('-').map(Number);
    const dateFor = (day: number) => toISODate(new Date(y, m - 1, Math.min(day, lastDay)));
    const isCurrent = offset === 0;

    for (const item of MONTHLY) {
      const variation = item.variation ?? 0;
      const amount = money(item.base * (1 + between(-variation, variation, r)));
      result.push({
        description: item.description,
        type: item.type,
        category: item.category,
        paymentMethod: item.paymentMethod,
        amount,
        date: dateFor(item.day),
        isDemo: true,
      });
    }

    // Renda extra em alguns meses.
    if (offset % 2 === 1) {
      result.push({
        description: 'Projeto freelance',
        type: 'income',
        category: 'outros',
        paymentMethod: 'pix',
        amount: money(between(650, 1400, r)),
        date: dateFor(22),
        notes: 'Renda extra',
        isDemo: true,
      });
    }

    for (const v of VARIABLE) {
      // No mês corrente, lazer e delivery um pouco acima do padrão (gera alertas realistas).
      const boost = isCurrent && (v.category === 'lazer' || v.description.includes('Delivery de comida')) ? 1.6 : 1;
      const count = Math.round(between(v.perMonth[0], v.perMonth[1], r) * (boost > 1 ? 1.4 : 1));
      for (let i = 0; i < count; i++) {
        result.push({
          description: pick(v.description, r),
          type: 'expense',
          category: v.category,
          paymentMethod: pick(v.paymentMethod, r),
          amount: money(between(v.range[0], v.range[1], r) * boost),
          date: dateFor(1 + Math.floor(r() * lastDay)),
          isDemo: true,
        });
      }
    }

    // Compra pontual de tecnologia três meses atrás.
    if (offset === 3) {
      result.push({
        description: 'Fone de ouvido bluetooth',
        type: 'expense',
        category: 'tecnologia',
        paymentMethod: 'credito',
        amount: 389.9,
        date: dateFor(14),
        isDemo: true,
      });
    }
  }

  // Nunca criar lançamentos no futuro.
  return result.filter((t) => t.date <= today);
}

export function buildDemoGoals(today = todayISO()): GoalInput[] {
  const key = monthKey(today);
  const deadline = (monthsAhead: number) => `${addMonthsToKey(key, monthsAhead)}-28`;
  return [
    {
      name: 'Reserva de emergência',
      description: 'Seis meses de custo de vida guardados para imprevistos.',
      targetAmount: 10000,
      currentAmount: 4200,
      deadline: deadline(10),
      isDemo: true,
    },
    {
      name: 'Comprar um notebook',
      description: 'Notebook novo para estudos e trabalho.',
      targetAmount: 5000,
      currentAmount: 2750,
      deadline: deadline(5),
      isDemo: true,
    },
    {
      name: 'Viagem',
      description: 'Férias de fim de ano.',
      targetAmount: 4000,
      currentAmount: 900,
      deadline: deadline(8),
      isDemo: true,
    },
  ];
}

export function buildDemoCards(): CreditCardInput[] {
  return [
    { name: 'Cartão Principal', brand: 'mastercard', theme: 'violet', limit: 8000, usedLimit: 2340.55, closingDay: 3, dueDay: 10, isDemo: true },
    { name: 'Cartão Viagens', brand: 'visa', theme: 'ocean', limit: 5000, usedLimit: 4210, closingDay: 20, dueDay: 28, isDemo: true },
  ];
}
