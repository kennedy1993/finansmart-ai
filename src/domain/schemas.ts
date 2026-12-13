import { z } from 'zod';
import { parseMoneyInput } from '@/utils/format';
import { isValidISODate } from '@/utils/date';

export const CATEGORY_IDS = [
  'moradia', 'alimentacao', 'transporte', 'saude', 'educacao', 'lazer',
  'tecnologia', 'compras', 'salario', 'investimentos', 'outros',
] as const;
export const PAYMENT_IDS = ['pix', 'debito', 'credito', 'dinheiro', 'boleto', 'transferencia'] as const;
export const BRAND_IDS = ['visa', 'mastercard', 'elo', 'amex', 'hipercard'] as const;
export const THEME_IDS = ['violet', 'ocean', 'graphite', 'emerald', 'sunset'] as const;

export const MAX_AMOUNT = 100_000_000;

/** Valor monetário digitado em texto (aceita "1.250,50", "1250.5", "R$ 30"). */
const moneyField = (opts: { allowZero?: boolean; label: string }) =>
  z
    .string()
    .trim()
    .min(1, `Informe ${opts.label}.`)
    .refine((v) => parseMoneyInput(v) !== null, 'Valor inválido. Use o formato 1.250,00.')
    .refine((v) => {
      const n = parseMoneyInput(v);
      return n === null || n >= 0;
    }, 'O valor não pode ser negativo.')
    .refine((v) => {
      const n = parseMoneyInput(v);
      return n === null || opts.allowZero || n > 0;
    }, 'O valor deve ser maior que zero.')
    .refine((v) => {
      const n = parseMoneyInput(v);
      return n === null || n <= MAX_AMOUNT;
    }, 'Valor acima do permitido.');

const dateField = z
  .string()
  .min(1, 'Informe a data.')
  .refine(isValidISODate, 'Data inválida.');

const dayField = (label: string) =>
  z.coerce
    .number({ error: `Informe o ${label}.` })
    .int('Use um número inteiro.')
    .min(1, 'Entre 1 e 31.')
    .max(31, 'Entre 1 e 31.');

/* ---------- Formulários ---------- */

export const transactionFormSchema = z.object({
  type: z.enum(['income', 'expense']),
  description: z.string().trim().min(2, 'Descreva a transação (mín. 2 caracteres).').max(80, 'Máximo de 80 caracteres.'),
  amount: moneyField({ label: 'o valor' }),
  category: z.enum(CATEGORY_IDS, { error: 'Selecione uma categoria.' }),
  date: dateField,
  paymentMethod: z.enum(PAYMENT_IDS, { error: 'Selecione a forma de pagamento.' }),
  notes: z.string().trim().max(240, 'Máximo de 240 caracteres.').optional(),
});
export type TransactionFormValues = z.infer<typeof transactionFormSchema>;

export const goalFormSchema = z
  .object({
    name: z.string().trim().min(2, 'Dê um nome à meta.').max(60, 'Máximo de 60 caracteres.'),
    description: z.string().trim().max(200, 'Máximo de 200 caracteres.').optional(),
    targetAmount: moneyField({ label: 'o valor desejado' }),
    currentAmount: moneyField({ label: 'o valor acumulado', allowZero: true }),
    deadline: z.string().optional().refine((v) => !v || isValidISODate(v), 'Data inválida.'),
  });
export type GoalFormValues = z.infer<typeof goalFormSchema>;

export const cardFormSchema = z
  .object({
    name: z.string().trim().min(2, 'Dê um nome ao cartão.').max(40, 'Máximo de 40 caracteres.'),
    brand: z.enum(BRAND_IDS),
    theme: z.enum(THEME_IDS),
    limit: moneyField({ label: 'o limite total' }),
    usedLimit: moneyField({ label: 'o limite utilizado', allowZero: true }),
    closingDay: dayField('dia de fechamento'),
    dueDay: dayField('dia de vencimento'),
  })
  .refine(
    (v) => {
      const limit = parseMoneyInput(v.limit);
      const used = parseMoneyInput(v.usedLimit);
      return limit === null || used === null || used <= limit;
    },
    { message: 'O limite utilizado não pode ser maior que o limite total.', path: ['usedLimit'] },
  );
export type CardFormInput = z.input<typeof cardFormSchema>;
export type CardFormValues = z.output<typeof cardFormSchema>;

/* ---------- Conta ---------- */

const emailField = z.string().trim().min(1, 'Informe o e-mail.').max(254, 'E-mail muito longo.').regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'E-mail inválido.');
export const emailOnlyFormSchema = z.object({ email: emailField });
export type EmailOnlyFormValues = z.infer<typeof emailOnlyFormSchema>;

export const loginFormSchema = z.object({
  email: emailField,
  password: z.string().min(1, 'Informe a senha.').max(200, 'Senha muito longa.'),
});
export type LoginFormValues = z.infer<typeof loginFormSchema>;

export const registerFormSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe seu nome (mín. 2 caracteres).').max(60, 'Máximo de 60 caracteres.'),
    email: emailField,
    password: z.string().min(8, 'A senha deve ter pelo menos 8 caracteres.').max(200, 'Senha muito longa.'),
    confirmPassword: z.string(),
    withDemo: z.boolean(),
    acceptTerms: z.boolean().refine((v) => v, 'É preciso aceitar para criar a conta.'),
  })
  .refine((v) => v.password === v.confirmPassword, { message: 'As senhas não conferem.', path: ['confirmPassword'] });
export type RegisterFormValues = z.infer<typeof registerFormSchema>;

export const passwordResetFormSchema = z
  .object({
    password: z.string().min(8, 'A senha deve ter pelo menos 8 caracteres.').max(200, 'Senha muito longa.'),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: 'As senhas não conferem.',
    path: ['confirmPassword'],
  });
export type PasswordResetFormValues = z.infer<typeof passwordResetFormSchema>;

/* ---------- Validação do que vem do armazenamento ---------- */

const baseEntity = {
  id: z.string().min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
  isDemo: z.boolean().optional(),
};

export const transactionSchema = z.object({
  ...baseEntity,
  description: z.string().min(1),
  amount: z.number().positive().finite(),
  type: z.enum(['income', 'expense']),
  category: z.enum(CATEGORY_IDS),
  date: z.string().refine(isValidISODate),
  paymentMethod: z.enum(PAYMENT_IDS),
  notes: z.string().optional(),
});

export const goalSchema = z.object({
  ...baseEntity,
  name: z.string().min(1),
  description: z.string().optional(),
  targetAmount: z.number().positive().finite(),
  currentAmount: z.number().min(0).finite(),
  deadline: z.string().refine(isValidISODate).optional(),
});

export const creditCardSchema = z.object({
  ...baseEntity,
  name: z.string().min(1),
  brand: z.enum(BRAND_IDS),
  theme: z.enum(THEME_IDS),
  limit: z.number().positive().finite(),
  usedLimit: z.number().min(0).finite(),
  closingDay: z.number().int().min(1).max(31),
  dueDay: z.number().int().min(1).max(31),
});
