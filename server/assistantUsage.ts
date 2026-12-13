import type { Database } from './db/index.ts';

export const ASSISTANT_MONTHLY_LIMITS = {
  free: 4,
  pro: 20,
} as const;

export type AssistantPlan = keyof typeof ASSISTANT_MONTHLY_LIMITS;

export interface AssistantUsage {
  plan: AssistantPlan;
  period: string;
  used: number;
  limit: number;
  remaining: number;
  resetsAt: string;
}

function currentPeriod(now: Date) {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  return {
    key: `${year}-${String(month + 1).padStart(2, '0')}`,
    resetsAt: new Date(Date.UTC(year, month + 1, 1)).toISOString(),
  };
}

export async function getAssistantUsage(db: Database, userId: string, now = new Date()): Promise<AssistantUsage> {
  const accounts = await db.query<{ plan: AssistantPlan }>('SELECT plan FROM users WHERE id = ?', [userId]);
  const account = accounts[0];
  if (!account) throw new Error('Usuário autenticado não encontrado ao consultar a cota do assistente.');

  const { key, resetsAt } = currentPeriod(now);
  const usageRows = await db.query<{ count: number | string }>(
    'SELECT count FROM assistant_usage WHERE user_id = ? AND period = ?',
    [userId, key],
  );
  const limit = ASSISTANT_MONTHLY_LIMITS[account.plan];
  const used = Number(usageRows[0]?.count ?? 0);

  return { plan: account.plan, period: key, used, limit, remaining: Math.max(0, limit - used), resetsAt };
}

export async function consumeAssistantQuestion(
  db: Database,
  userId: string,
  now = new Date(),
): Promise<{ allowed: boolean; usage: AssistantUsage }> {
  const usage = await getAssistantUsage(db, userId, now);
  const updatedAt = now.toISOString();
  const rows = await db.query<{ count: number | string }>(
    `INSERT INTO assistant_usage (user_id, period, count, updated_at)
     VALUES (?, ?, 1, ?)
     ON CONFLICT (user_id, period) DO UPDATE
       SET count = assistant_usage.count + 1, updated_at = excluded.updated_at
       WHERE assistant_usage.count < ?
     RETURNING count`,
    [userId, usage.period, updatedAt, usage.limit],
  );

  if (rows.length === 0) return { allowed: false, usage: await getAssistantUsage(db, userId, now) };

  const used = Number(rows[0]!.count);
  return { allowed: true, usage: { ...usage, used, remaining: Math.max(0, usage.limit - used) } };
}
