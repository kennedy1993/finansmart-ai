import { z } from 'zod';
import { api, ApiError } from '@/services/api/client';

const assistantUsageSchema = z.object({
  plan: z.enum(['free', 'pro']),
  period: z.string(),
  used: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  remaining: z.number().int().nonnegative(),
  resetsAt: z.string(),
});

export type AssistantUsage = z.infer<typeof assistantUsageSchema>;

export async function fetchAssistantUsage(): Promise<AssistantUsage> {
  const result = assistantUsageSchema.safeParse(await api<unknown>('GET', '/api/assistant/usage'));
  if (!result.success) throw new ApiError(500, 'Não foi possível ler sua cota de uso da IA.');
  return result.data;
}
