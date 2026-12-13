import { z } from 'zod';
import { BRAND_IDS, CATEGORY_IDS, MAX_AMOUNT, PAYMENT_IDS, THEME_IDS } from '@/domain/schemas';
import { isValidISODate } from '@/utils/date';
import { HttpError } from './http.ts';

/** Validação no servidor: nunca confie no que vem do navegador. */

const money = z.number().finite().max(MAX_AMOUNT, 'Valor acima do permitido.');
const positiveMoney = money.min(0.01, 'O valor deve ser maior que zero.');
const nonNegativeMoney = money.min(0, 'O valor não pode ser negativo.');
const isoDate = z.string().refine(isValidISODate, 'Data inválida.');
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo de ${max} caracteres.`)
    .optional()
    .transform((v) => (v ? v : undefined));

export const transactionInputSchema = z.object({
  description: z.string().trim().min(1, 'Descreva a transação.').max(120, 'Máximo de 120 caracteres.'),
  amount: positiveMoney,
  type: z.enum(['income', 'expense']),
  category: z.enum(CATEGORY_IDS),
  date: isoDate,
  paymentMethod: z.enum(PAYMENT_IDS),
  notes: optionalText(500),
  isDemo: z.boolean().optional(),
});

export const goalInputSchema = z.object({
  name: z.string().trim().min(1, 'Dê um nome à meta.').max(80, 'Máximo de 80 caracteres.'),
  description: optionalText(300),
  targetAmount: positiveMoney,
  currentAmount: nonNegativeMoney,
  deadline: isoDate.optional(),
  isDemo: z.boolean().optional(),
});

export const cardInputSchema = z
  .object({
    name: z.string().trim().min(1, 'Dê um nome ao cartão.').max(60, 'Máximo de 60 caracteres.'),
    brand: z.enum(BRAND_IDS),
    theme: z.enum(THEME_IDS),
    limit: positiveMoney,
    usedLimit: nonNegativeMoney,
    closingDay: z.number().int().min(1).max(31),
    dueDay: z.number().int().min(1).max(31),
    isDemo: z.boolean().optional(),
  })
  .refine((v) => v.usedLimit <= v.limit, {
    message: 'O limite utilizado não pode ser maior que o limite total.',
    path: ['usedLimit'],
  });

const email = z
  .string({ error: 'Informe o e-mail.' })
  .trim()
  .toLowerCase()
  .max(254, 'E-mail muito longo.')
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'E-mail inválido.');
const name = z.string({ error: 'Informe seu nome.' }).trim().min(2, 'Informe seu nome (mín. 2 caracteres).').max(60, 'Máximo de 60 caracteres.');
/** Limite máximo evita uso do hash de senha como vetor de negação de serviço. */
const newPassword = z
  .string({ error: 'Informe a senha.' })
  .min(8, 'A senha deve ter pelo menos 8 caracteres.')
  .max(200, 'Senha muito longa.');

export const registerSchema = z.object({ name, email, password: newPassword, acceptTerms: z.literal(true) });
export const resendVerificationSchema = z.object({ email });
export const requestPasswordResetSchema = z.object({ email });
export const verifyEmailSchema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'Link de verificação inválido.') });
export const resetPasswordSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'Link de recuperação inválido.'),
  password: newPassword,
});
export const loginSchema = z.object({
  email,
  password: z.string({ error: 'Informe a senha.' }).min(1, 'Informe a senha.').max(200),
});
export const updateProfileSchema = z.object({ name });
export const deleteAccountSchema = z.object({ password: z.string().min(1, 'Informe sua senha.').max(200) });

/** Valida e transforma erros do Zod em 400 com mensagens por campo. */
export function parseOr400<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join('.') || '_';
    fields[key] ??= issue.message;
  }
  const first = Object.values(fields)[0] ?? 'Dados inválidos.';
  throw new HttpError(400, first, fields);
}
