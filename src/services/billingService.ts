import { z } from 'zod';
import { api, ApiError } from './api/client';

const subscriptionSchema = z.object({
  status: z.enum(['pending', 'authorized', 'paused', 'cancelled', 'expired']),
  checkoutUrl: z.string().url().nullable(),
  nextPaymentAt: z.string().nullable(),
  currentPeriodEnd: z.string().nullable(),
});

const billingStatusSchema = z.object({
  plan: z.enum(['free', 'pro']),
  monthlyPriceCents: z.number().int().positive(),
  subscription: subscriptionSchema.nullable(),
  configured: z.boolean(),
});

export type BillingStatus = z.infer<typeof billingStatusSchema>;

function parseStatus(data: unknown): BillingStatus {
  const parsed = billingStatusSchema.safeParse(data);
  if (!parsed.success) throw new ApiError(500, 'Resposta inesperada ao consultar sua assinatura.');
  return parsed.data;
}

export const billingService = {
  async status(): Promise<BillingStatus> {
    return parseStatus(await api('GET', '/api/billing/status'));
  },
  async checkout(): Promise<string> {
    const result = z.object({ checkoutUrl: z.string().url() }).safeParse(await api('POST', '/api/billing/checkout', { body: {} }));
    if (!result.success) throw new ApiError(500, 'Não foi possível iniciar o pagamento.');
    return result.data.checkoutUrl;
  },
  async cancel(): Promise<void> {
    await api('POST', '/api/billing/cancel', { body: {} });
  },
};
