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

export function effectiveAssistantPlan(
  plan: AssistantPlan,
  subscription: { status: string; currentPeriodEnd: string | null } | null,
  now: Date,
): AssistantPlan {
  if (!subscription) return plan;
  const periodEnd = subscription.currentPeriodEnd ? Date.parse(subscription.currentPeriodEnd) : Number.NaN;
  const periodIsActive = Number.isFinite(periodEnd) && periodEnd > now.getTime();
  if (subscription.status === 'authorized' && periodIsActive) return 'pro';
  if (subscription.status === 'cancelled' && periodIsActive) return 'pro';
  return 'free';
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
  const accounts = await db.query<{
    plan: AssistantPlan;
    subscription_status: string | null;
    current_period_end: string | null;
  }>(
    `SELECT u.plan, s.status AS subscription_status, s.current_period_end
       FROM users u LEFT JOIN billing_subscriptions s ON s.user_id = u.id
      WHERE u.id = ?`,
    [userId],
  );
  const account = accounts[0];
  if (!account) throw new Error('Usuário autenticado não encontrado ao consultar a cota do assistente.');
  const plan = effectiveAssistantPlan(
    account.plan,
    account.subscription_status ? { status: account.subscription_status, currentPeriodEnd: account.current_period_end } : null,
    now,
  );

  const { key, resetsAt } = currentPeriod(now);
  const usageRows = await db.query<{ count: number | string }>(
    'SELECT count FROM assistant_usage WHERE user_id = ? AND period = ?',
    [userId, key],
  );
  const limit = ASSISTANT_MONTHLY_LIMITS[plan];
  const used = Number(usageRows[0]?.count ?? 0);

  return { plan, period: key, used, limit, remaining: Math.max(0, limit - used), resetsAt };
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
