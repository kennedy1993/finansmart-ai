import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import type { Database } from './db/index.ts';
import { consumeAssistantQuestion, effectiveAssistantPlan, getAssistantUsage } from './assistantUsage.ts';
import { type AssistantEnv, handleAssistantRequest, MAX_BODY_BYTES } from './assistantHandler.ts';
import { getDummyHash, hashPassword, verifyPassword } from './auth/password.ts';
import { hashAuthToken, issueAuthToken } from './auth/tokens.ts';
import {
  cancelMercadoPagoSubscription,
  createMercadoPagoSubscription,
  getMercadoPagoAuthorizedPayment,
  getMercadoPagoSubscription,
  MercadoPagoError,
  PRO_MONTHLY_PRICE_CENTS,
  verifyMercadoPagoWebhookSignature,
  type MercadoPagoConfig,
  type MercadoPagoSubscription,
} from './billing/mercadoPago.ts';
import { emailLink, EmailDeliveryError, isEmailConfigured, sendEmail, type BrevoConfig, type EmailMessage } from './email/brevo.ts';
import {
  createSession,
  deleteExpiredSessions,
  deleteSession,
  findSessionUser,
  type PublicUser,
  SESSION_COOKIE,
  SESSION_TTL_MS,
} from './auth/sessions.ts';
import {
  clientIp,
  HttpError,
  isHttps,
  parseCookies,
  readJson,
  sendEmpty,
  sendJson,
  serializeCookie,
} from './http.ts';
import { createRateLimiter } from './rateLimit.ts';
import { createEntityRepository, ENTITIES, type EntityName } from './repositories.ts';
import {
  cardInputSchema,
  deleteAccountSchema,
  goalInputSchema,
  loginSchema,
  parseOr400,
  requestPasswordResetSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  transactionInputSchema,
  updateProfileSchema,
  verifyEmailSchema,
} from './validation.ts';
import { LEGAL_VERSIONS } from '@/legal/documents';

export interface ApiConfig {
  groq: AssistantEnv;
  email: BrevoConfig;
  mercadoPago: MercadoPagoConfig;
  /** Confiar em X-Forwarded-For / X-Forwarded-Proto (somente atrás de proxy reverso confiável). */
  trustProxy: boolean;
  /** `auto` = cookie Secure quando a requisição chega por HTTPS. */
  cookieSecure: 'auto' | boolean;
  assistantRateLimitPerMin: number;
  /** Contas novas por IP por hora. */
  registerRateLimitPerHour: number;
}

/** Cabeçalho obrigatório em requisições que alteram dados (proteção contra CSRF). */
export const CSRF_HEADER = 'x-finansmart-request';

const SMALL_BODY = 16 * 1024;
const BULK_BODY = 1024 * 1024;
const MAX_BULK_ITEMS = 1000;

const INPUT_SCHEMAS: Record<EntityName, z.ZodType<Record<string, unknown>>> = {
  transactions: transactionInputSchema,
  goals: goalInputSchema,
  cards: cardInputSchema,
};

type Handler = (ctx: Ctx) => Promise<void>;
interface Ctx {
  req: IncomingMessage;
  res: ServerResponse;
  params: string[];
  user: PublicUser | null;
  token: string | null;
}

export function createApi(db: Database, config: ApiConfig) {
  const repos = {
    transactions: createEntityRepository(ENTITIES.transactions),
    goals: createEntityRepository(ENTITIES.goals),
    cards: createEntityRepository(ENTITIES.cards),
  };

  const limits = {
    loginByIp: createRateLimiter(30, 15 * 60_000),
    loginByEmail: createRateLimiter(10, 15 * 60_000),
    register: createRateLimiter(config.registerRateLimitPerHour, 60 * 60_000),
    assistant: createRateLimiter(config.assistantRateLimitPerMin, 60_000),
    resendVerificationByIp: createRateLimiter(10, 60 * 60_000),
    resendVerificationByEmail: createRateLimiter(3, 60 * 60_000),
    passwordResetByIp: createRateLimiter(10, 60 * 60_000),
    passwordResetByEmail: createRateLimiter(3, 60 * 60_000),
    passwordResetByTokenIp: createRateLimiter(20, 15 * 60_000),
    billingCheckout: createRateLimiter(5, 60 * 60_000),
    billingCancel: createRateLimiter(10, 60 * 60_000),
  };
  const billingCheckoutsInFlight = new Set<string>();

  // Limpeza periódica de sessões expiradas.
  const cleanup = setInterval(() => {
    void Promise.all([
      deleteExpiredSessions(db),
      db.run('DELETE FROM auth_tokens WHERE expires_at <= ?', [new Date().toISOString()]),
    ]).catch((error: unknown) => console.error('[api] falha ao limpar sessões e tokens expirados:', error));
  }, 60 * 60_000);
  cleanup.unref?.();

  const secureCookie = (req: IncomingMessage) =>
    config.cookieSecure === 'auto' ? isHttps(req, config.trustProxy) : config.cookieSecure;

  function setSessionCookie(ctx: Ctx, token: string) {
    ctx.res.setHeader(
      'Set-Cookie',
      serializeCookie(SESSION_COOKIE, token, { maxAgeSeconds: SESSION_TTL_MS / 1000, secure: secureCookie(ctx.req) }),
    );
  }
  function clearSessionCookie(ctx: Ctx) {
    ctx.res.setHeader('Set-Cookie', serializeCookie(SESSION_COOKIE, '', { maxAgeSeconds: 0, secure: secureCookie(ctx.req) }));
  }
  function requireUser(ctx: Ctx): PublicUser {
    if (!ctx.user) throw new HttpError(401, 'Sua sessão expirou. Entre novamente.');
    return ctx.user;
  }

  type BillingStatus = 'pending' | 'authorized' | 'paused' | 'cancelled' | 'expired';

  function normalizeBillingStatus(status: string): BillingStatus {
    if (status === 'pending' || status === 'authorized' || status === 'paused' || status === 'cancelled') return status;
    console.error('[billing] status desconhecido do Mercado Pago:', status);
    return 'expired';
  }

  function paidPeriodEnd(
    status: BillingStatus,
    existingEnd: string | null,
    remoteEnd: string | null,
    paymentConfirmed: boolean,
  ): string | null {
    if (status === 'cancelled') return existingEnd;
    return paymentConfirmed ? remoteEnd ?? existingEnd : existingEnd;
  }

  async function saveBillingSubscription(
    userId: string,
    remote: MercadoPagoSubscription,
    options: { source: 'checkout' | 'webhook'; checkoutUrl?: string; paymentConfirmed?: boolean },
  ) {
    const now = new Date();
    const nowIso = now.toISOString();
    const existingRows = await db.query<{
      provider_subscription_id: string;
      status: BillingStatus;
      checkout_url: string | null;
      next_payment_at: string | null;
      current_period_end: string | null;
      created_at: string;
    }>(
      `SELECT provider_subscription_id, status, checkout_url, next_payment_at, current_period_end, created_at
         FROM billing_subscriptions WHERE user_id = ?`,
      [userId],
    );
    const existing = existingRows[0];
    if (existing && existing.provider_subscription_id !== remote.id && options.source === 'webhook') return false;
    if (existing && existing.provider_subscription_id !== remote.id && options.source === 'checkout') {
      const currentPeriodIsActive =
        existing.current_period_end !== null && Date.parse(existing.current_period_end) > now.getTime();
      if (existing.status === 'pending' || existing.status === 'authorized' || (existing.status === 'cancelled' && currentPeriodIsActive)) {
        return false;
      }
    }

    const providerStatus = normalizeBillingStatus(remote.status);
    const sameSubscription = existing?.provider_subscription_id === remote.id;
    const status =
      sameSubscription && existing.status !== 'pending' && providerStatus === 'pending' ? existing.status : providerStatus;
    const currentPeriodEnd = paidPeriodEnd(
      status,
      sameSubscription ? existing.current_period_end : null,
      remote.nextPaymentAt,
      options.paymentConfirmed ?? false,
    );
    const nextPaymentAt = remote.nextPaymentAt ?? (sameSubscription ? existing.next_payment_at : null);
    const checkoutUrl = remote.initPoint ?? options.checkoutUrl ?? (sameSubscription ? existing.checkout_url : null);

    const plan = effectiveAssistantPlan('free', { status, currentPeriodEnd }, now);
    return db.transaction(async (tx) => {
      const saved = await tx.run(
        `INSERT INTO billing_subscriptions
          (user_id, provider_subscription_id, status, checkout_url, next_payment_at, current_period_end, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (user_id) DO UPDATE SET
           provider_subscription_id = excluded.provider_subscription_id,
           status = excluded.status,
           checkout_url = excluded.checkout_url,
           next_payment_at = excluded.next_payment_at,
           current_period_end = excluded.current_period_end,
           updated_at = excluded.updated_at
         WHERE billing_subscriptions.provider_subscription_id = excluded.provider_subscription_id
            OR billing_subscriptions.status IN ('cancelled', 'paused', 'expired')`,
        [
          userId,
          remote.id,
          status,
          checkoutUrl,
          nextPaymentAt,
          currentPeriodEnd,
          sameSubscription ? existing.created_at : nowIso,
          nowIso,
        ],
      );
      if (saved === 0) return false;
      await tx.run('UPDATE users SET plan = ?, updated_at = ? WHERE id = ?', [plan, nowIso, userId]);
      return true;
    });
  }

  function mercadoPagoHttpError(error: MercadoPagoError): HttpError {
    console.error(`[billing] Mercado Pago falhou (HTTP ${error.status}):`, error.message);
    return new HttpError(
      error.status === 503 ? 503 : 502,
      'Não foi possível concluir a operação de assinatura. Tente novamente mais tarde.',
      undefined,
      error.status === 503 ? 'BILLING_NOT_CONFIGURED' : 'BILLING_PROVIDER_ERROR',
    );
  }

  function requireEmailService() {
    if (!isEmailConfigured(config.email)) {
      throw new HttpError(503, 'O envio de e-mails ainda não está configurado.', undefined, 'EMAIL_NOT_CONFIGURED');
    }
  }

  async function deliverAuthEmail(message: EmailMessage) {
    try {
      await sendEmail(config.email, message);
    } catch (error) {
      if (!(error instanceof EmailDeliveryError)) throw error;
      console.error('[email] falha na entrega da mensagem:', error.message);
      throw new HttpError(503, 'Não foi possível enviar o e-mail agora. Tente novamente mais tarde.', undefined, 'EMAIL_DELIVERY_FAILED');
    }
  }

  function verificationEmail(to: string, token: string): EmailMessage {
    const url = emailLink(config.email, 'verificar-email', token);
    return {
      to,
      subject: 'Confirme seu e-mail no FinanSmart AI',
      text: `Para confirmar seu e-mail, abra: ${url}\n\nO link expira em 24 horas. Se você não criou a conta, ignore esta mensagem.`,
      html: `<p>Confirme seu e-mail para ativar sua conta no FinanSmart AI.</p><p><a href="${url}">Confirmar e-mail</a></p><p>O link expira em 24 horas. Se você não criou a conta, ignore esta mensagem.</p>`,
    };
  }

  function passwordResetEmail(to: string, token: string): EmailMessage {
    const url = emailLink(config.email, 'redefinir-senha', token);
    return {
      to,
      subject: 'Redefina sua senha do FinanSmart AI',
      text: `Para criar uma nova senha, abra: ${url}\n\nO link expira em 30 minutos. Se você não pediu a redefinição, ignore esta mensagem.`,
      html: `<p>Recebemos uma solicitação para redefinir a senha da sua conta FinanSmart AI.</p><p><a href="${url}">Criar nova senha</a></p><p>O link expira em 30 minutos. Se você não pediu a redefinição, ignore esta mensagem.</p>`,
    };
  }

  /* ---------------- Autenticação ---------------- */

  const register: Handler = async (ctx) => {
    if (!limits.register.hit(clientIp(ctx.req, config.trustProxy))) {
      throw new HttpError(429, 'Muitas contas criadas a partir desta rede. Tente mais tarde.');
    }
    const input = parseOr400(registerSchema, await readJson(ctx.req, SMALL_BODY));
    requireEmailService();
    const exists = await db.query('SELECT 1 AS found FROM users WHERE email = ?', [input.email]);
    if (exists.length > 0) throw new HttpError(409, 'Já existe uma conta com este e-mail.', { email: 'Já existe uma conta com este e-mail.' });

    const now = new Date().toISOString();
    const user: PublicUser = { id: randomUUID(), name: input.name, email: input.email, createdAt: now };
    const passwordHash = await hashPassword(input.password);
    const token = await db
      .transaction(async (tx) => {
        await tx.run(
          `INSERT INTO users (id, email, name, password_hash, email_verified, created_at, updated_at)
           VALUES (?, ?, ?, ?, FALSE, ?, ?)`,
          [user.id, user.email, user.name, passwordHash, now, now],
        );
        await tx.run(
          'INSERT INTO legal_acceptances (id, user_id, terms_version, privacy_version, accepted_at) VALUES (?, ?, ?, ?, ?)',
          [randomUUID(), user.id, LEGAL_VERSIONS.terms, LEGAL_VERSIONS.privacy, now],
        );
        return issueAuthToken(tx, user.id, 'verify_email');
      })
      .catch((error: unknown) => {
        // Cadastro simultâneo com o mesmo e-mail: viola o UNIQUE (23505 no PostgreSQL).
        const code = (error as { code?: string }).code;
        if (code === '23505' || /UNIQUE/i.test(String(error))) {
          throw new HttpError(409, 'Já existe uma conta com este e-mail.', { email: 'Já existe uma conta com este e-mail.' });
        }
        throw error;
      });
    await deliverAuthEmail(verificationEmail(user.email, token));
    sendJson(ctx.res, 201, { verificationRequired: true, email: user.email });
  };

  const login: Handler = async (ctx) => {
    const ip = clientIp(ctx.req, config.trustProxy);
    const input = parseOr400(loginSchema, await readJson(ctx.req, SMALL_BODY));
    if (!limits.loginByIp.hit(ip) || !limits.loginByEmail.hit(input.email)) {
      throw new HttpError(429, 'Muitas tentativas de login. Aguarde alguns minutos.');
    }
    const rows = await db.query<{
      id: string;
      name: string;
      email: string;
      created_at: string;
      password_hash: string;
      email_verified: boolean;
    }>(
      'SELECT id, name, email, created_at, password_hash, email_verified FROM users WHERE email = ?',
      [input.email],
    );
    const row = rows[0];
    // Mesmo sem conta, calcula um hash para não revelar pelo tempo de resposta se o e-mail existe.
    const valid = await verifyPassword(input.password, row?.password_hash ?? (await getDummyHash()));
    if (!row || !valid) throw new HttpError(401, 'E-mail ou senha incorretos.');
    if (!row.email_verified) {
      throw new HttpError(403, 'Confirme seu e-mail antes de entrar.', undefined, 'EMAIL_NOT_VERIFIED');
    }

    limits.loginByEmail.reset(input.email);
    const session = await createSession(db, row.id);
    setSessionCookie(ctx, session.token);
    sendJson(ctx.res, 200, { user: { id: row.id, name: row.name, email: row.email, createdAt: row.created_at } });
  };

  const verifyEmail: Handler = async (ctx) => {
    const input = parseOr400(verifyEmailSchema, await readJson(ctx.req, SMALL_BODY));
    const now = new Date().toISOString();
    const tokenHash = hashAuthToken(input.token);
    await db.transaction(async (tx) => {
      const tokens = await tx.query<{ user_id: string }>(
        `DELETE FROM auth_tokens
          WHERE token_hash = ? AND purpose = 'verify_email' AND expires_at > ?
          RETURNING user_id`,
        [tokenHash, now],
      );
      const token = tokens[0];
      if (!token) throw new HttpError(400, 'Link inválido ou expirado. Solicite um novo e-mail.', undefined, 'AUTH_TOKEN_INVALID');
      await tx.run('UPDATE users SET email_verified = TRUE, updated_at = ? WHERE id = ?', [now, token.user_id]);
      await tx.run("DELETE FROM auth_tokens WHERE user_id = ? AND purpose = 'verify_email'", [token.user_id]);
    });
    sendJson(ctx.res, 200, { verified: true });
  };

  const resendVerification: Handler = async (ctx) => {
    const input = parseOr400(resendVerificationSchema, await readJson(ctx.req, SMALL_BODY));
    requireEmailService();
    const ip = clientIp(ctx.req, config.trustProxy);
    if (!limits.resendVerificationByIp.hit(ip) || !limits.resendVerificationByEmail.hit(input.email)) {
      throw new HttpError(429, 'Muitas solicitações. Aguarde antes de tentar novamente.');
    }

    const rows = await db.query<{ id: string; email_verified: boolean }>(
      'SELECT id, email_verified FROM users WHERE email = ?',
      [input.email],
    );
    const user = rows[0];
    if (user && !user.email_verified) {
      const token = await db.transaction((tx) => issueAuthToken(tx, user.id, 'verify_email'));
      await deliverAuthEmail(verificationEmail(input.email, token));
    }
    sendJson(ctx.res, 202, { message: 'Se a conta existir e precisar de confirmação, enviaremos um novo link.' });
  };

  const requestPasswordReset: Handler = async (ctx) => {
    const input = parseOr400(requestPasswordResetSchema, await readJson(ctx.req, SMALL_BODY));
    requireEmailService();
    const ip = clientIp(ctx.req, config.trustProxy);
    if (!limits.passwordResetByIp.hit(ip) || !limits.passwordResetByEmail.hit(input.email)) {
      throw new HttpError(429, 'Muitas solicitações. Aguarde antes de tentar novamente.');
    }

    const rows = await db.query<{ id: string; email_verified: boolean }>(
      'SELECT id, email_verified FROM users WHERE email = ?',
      [input.email],
    );
    const user = rows[0];
    if (user?.email_verified) {
      const token = await db.transaction((tx) => issueAuthToken(tx, user.id, 'reset_password'));
      await deliverAuthEmail(passwordResetEmail(input.email, token));
    }
    sendJson(ctx.res, 202, { message: 'Se houver uma conta verificada com este e-mail, enviaremos instruções para redefinir a senha.' });
  };

  const resetPassword: Handler = async (ctx) => {
    const input = parseOr400(resetPasswordSchema, await readJson(ctx.req, SMALL_BODY));
    if (!limits.passwordResetByTokenIp.hit(clientIp(ctx.req, config.trustProxy))) {
      throw new HttpError(429, 'Muitas tentativas de redefinição. Aguarde alguns minutos.');
    }
    const tokenHash = hashAuthToken(input.token);
    const now = new Date().toISOString();
    const validTokens = await db.query<{ user_id: string }>(
      `SELECT user_id FROM auth_tokens
        WHERE token_hash = ? AND purpose = 'reset_password' AND expires_at > ?`,
      [tokenHash, now],
    );
    if (!validTokens[0]) throw new HttpError(400, 'Link inválido ou expirado. Solicite uma nova redefinição.', undefined, 'AUTH_TOKEN_INVALID');

    const passwordHash = await hashPassword(input.password);
    const resetAt = new Date().toISOString();
    await db.transaction(async (tx) => {
      const tokens = await tx.query<{ user_id: string }>(
        `DELETE FROM auth_tokens
          WHERE token_hash = ? AND purpose = 'reset_password' AND expires_at > ?
          RETURNING user_id`,
        [tokenHash, resetAt],
      );
      const token = tokens[0];
      if (!token) throw new HttpError(400, 'Link inválido ou expirado. Solicite uma nova redefinição.', undefined, 'AUTH_TOKEN_INVALID');
      await tx.run('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', [passwordHash, resetAt, token.user_id]);
      await tx.run('DELETE FROM sessions WHERE user_id = ?', [token.user_id]);
      await tx.run('DELETE FROM auth_tokens WHERE user_id = ?', [token.user_id]);
    });
    sendEmpty(ctx.res);
  };

  const logout: Handler = async (ctx) => {
    if (ctx.token) await deleteSession(db, ctx.token);
    clearSessionCookie(ctx);
    sendEmpty(ctx.res);
  };

  const me: Handler = async (ctx) => {
    sendJson(ctx.res, 200, { user: requireUser(ctx) });
  };

  const updateMe: Handler = async (ctx) => {
    const user = requireUser(ctx);
    const input = parseOr400(updateProfileSchema, await readJson(ctx.req, SMALL_BODY));
    await db.run('UPDATE users SET name = ?, updated_at = ? WHERE id = ?', [input.name, new Date().toISOString(), user.id]);
    sendJson(ctx.res, 200, { user: { ...user, name: input.name } });
  };

  const deleteMe: Handler = async (ctx) => {
    const user = requireUser(ctx);
    const input = parseOr400(deleteAccountSchema, await readJson(ctx.req, SMALL_BODY));
    const rows = await db.query<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = ?', [user.id]);
    if (!rows[0] || !(await verifyPassword(input.password, rows[0].password_hash))) {
      throw new HttpError(401, 'Senha incorreta.', { password: 'Senha incorreta.' });
    }
    const subscriptions = await db.query<{ provider_subscription_id: string; status: BillingStatus }>(
      'SELECT provider_subscription_id, status FROM billing_subscriptions WHERE user_id = ?',
      [user.id],
    );
    const subscription = subscriptions[0];
    if (subscription && (subscription.status === 'pending' || subscription.status === 'authorized')) {
      if (!config.mercadoPago.accessToken?.trim()) {
        throw new HttpError(503, 'Não foi possível cancelar a cobrança. Sua conta não foi excluída.', undefined, 'BILLING_NOT_CONFIGURED');
      }
      try {
        const remote = await cancelMercadoPagoSubscription(config.mercadoPago, subscription.provider_subscription_id);
        if (remote.externalReference !== user.id || remote.id !== subscription.provider_subscription_id) {
          throw new HttpError(502, 'O Mercado Pago retornou uma assinatura inesperada. Sua conta não foi excluída.');
        }
        const saved = await saveBillingSubscription(user.id, remote, { source: 'webhook' });
        if (!saved) throw new HttpError(409, 'A assinatura mudou durante a exclusão. Tente novamente.');
      } catch (error) {
        if (error instanceof MercadoPagoError) {
          console.error(`[billing] não foi possível cancelar antes da exclusão (HTTP ${error.status}).`);
          throw new HttpError(502, 'Não foi possível cancelar a cobrança. Sua conta não foi excluída. Tente novamente.');
        }
        throw error;
      }
    }
    // ON DELETE CASCADE remove sessões, transações, metas e cartões.
    await db.run('DELETE FROM users WHERE id = ?', [user.id]);
    clearSessionCookie(ctx);
    sendEmpty(ctx.res);
  };

  /* ---------------- Coleções ---------------- */

  const collection = (name: EntityName) => {
    const repo = repos[name];
    const schema = INPUT_SCHEMAS[name];
    return {
      list: (async (ctx) => {
        sendJson(ctx.res, 200, { items: await repo.list(db, requireUser(ctx).id) });
      }) satisfies Handler,
      create: (async (ctx) => {
        const user = requireUser(ctx);
        const input = parseOr400(schema, await readJson(ctx.req, SMALL_BODY));
        sendJson(ctx.res, 201, { item: await repo.create(db, user.id, input) });
      }) satisfies Handler,
      bulk: (async (ctx) => {
        const user = requireUser(ctx);
        const body = (await readJson(ctx.req, BULK_BODY)) as { items?: unknown };
        if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > MAX_BULK_ITEMS) {
          throw new HttpError(400, `Envie de 1 a ${MAX_BULK_ITEMS} itens.`);
        }
        const inputs = body.items.map((item) => parseOr400(schema, item));
        const items = await db.transaction((tx) => repo.createMany(tx, user.id, inputs));
        sendJson(ctx.res, 201, { items });
      }) satisfies Handler,
      update: (async (ctx) => {
        const user = requireUser(ctx);
        const input = parseOr400(schema, await readJson(ctx.req, SMALL_BODY));
        sendJson(ctx.res, 200, { item: await repo.update(db, user.id, ctx.params[0]!, input) });
      }) satisfies Handler,
      remove: (async (ctx) => {
        await repo.remove(db, requireUser(ctx).id, ctx.params[0]!);
        sendEmpty(ctx.res);
      }) satisfies Handler,
      removeDemo: (async (ctx) => {
        sendJson(ctx.res, 200, { removed: await repo.removeDemo(db, requireUser(ctx).id) });
      }) satisfies Handler,
      clear: (async (ctx) => {
        sendJson(ctx.res, 200, { removed: await repo.clear(db, requireUser(ctx).id) });
      }) satisfies Handler,
    };
  };

  /* ---------------- Assistente ---------------- */

  const assistant: Handler = async (ctx) => {
    const user = requireUser(ctx);
    if (!limits.assistant.hit(user.id)) {
      throw new HttpError(429, 'Muitas perguntas em pouco tempo. Aguarde um minuto.');
    }
    const body = await readJson(ctx.req, MAX_BODY_BYTES + 10_000);
    const result = await handleAssistantRequest(body, config.groq, async () => {
      const quota = await consumeAssistantQuestion(db, user.id);
      if (!quota.allowed) {
        throw new HttpError(
          429,
          `Você atingiu a cota mensal de ${quota.usage.limit} perguntas da IA conectada do plano ${quota.usage.plan === 'pro' ? 'Pro' : 'Free'}.`,
          undefined,
          'AI_MONTHLY_QUOTA',
        );
      }
    });
    sendJson(ctx.res, result.status, result.body);
  };

  const assistantUsage: Handler = async (ctx) => {
    const user = requireUser(ctx);
    sendJson(ctx.res, 200, await getAssistantUsage(db, user.id));
  };

  /* ---------------- Assinaturas ---------------- */

  const billingStatus: Handler = async (ctx) => {
    const user = requireUser(ctx);
    const rows = await db.query<{
      plan: 'free' | 'pro';
      status: BillingStatus | null;
      checkout_url: string | null;
      next_payment_at: string | null;
      current_period_end: string | null;
    }>(
      `SELECT u.plan, s.status, s.checkout_url, s.next_payment_at, s.current_period_end
         FROM users u LEFT JOIN billing_subscriptions s ON s.user_id = u.id
        WHERE u.id = ?`,
      [user.id],
    );
    const row = rows[0];
    if (!row) throw new HttpError(401, 'Sua sessão expirou. Entre novamente.');
    const subscription = row.status
      ? {
          status: row.status,
          checkoutUrl: row.checkout_url,
          nextPaymentAt: row.next_payment_at,
          currentPeriodEnd: row.current_period_end,
        }
      : null;
    const plan = effectiveAssistantPlan(
      row.plan,
      subscription ? { status: subscription.status, currentPeriodEnd: subscription.currentPeriodEnd } : null,
      new Date(),
    );
    sendJson(ctx.res, 200, {
      plan,
      monthlyPriceCents: PRO_MONTHLY_PRICE_CENTS,
      subscription,
      configured: Boolean(config.mercadoPago.accessToken?.trim() && config.mercadoPago.webhookSecret?.trim()),
    });
  };

  const createBillingCheckout: Handler = async (ctx) => {
    const user = requireUser(ctx);
    if (!limits.billingCheckout.hit(user.id)) {
      throw new HttpError(429, 'Muitas tentativas de iniciar assinatura. Tente novamente mais tarde.');
    }
    if (billingCheckoutsInFlight.has(user.id)) {
      throw new HttpError(409, 'Já existe uma solicitação de pagamento em andamento.');
    }
    billingCheckoutsInFlight.add(user.id);
    try {
      const currentRows = await db.query<{
        plan: 'free' | 'pro';
        provider_subscription_id: string;
        status: BillingStatus | null;
        checkout_url: string | null;
        current_period_end: string | null;
      }>(
        `SELECT u.plan, s.provider_subscription_id, s.status, s.checkout_url, s.current_period_end
           FROM users u LEFT JOIN billing_subscriptions s ON s.user_id = u.id
          WHERE u.id = ?`,
        [user.id],
      );
      const current = currentRows[0];
      if (!current) throw new HttpError(401, 'Sua sessão expirou. Entre novamente.');
      const subscription =
        current.status === null
          ? null
          : { status: current.status, currentPeriodEnd: current.current_period_end };
      if (effectiveAssistantPlan(current.plan, subscription, new Date()) === 'pro') {
        throw new HttpError(409, 'Sua conta já tem acesso ao plano Pro.', undefined, 'SUBSCRIPTION_ALREADY_ACTIVE');
      }
      if (current.status === 'authorized') {
        throw new HttpError(409, 'A assinatura foi autorizada e aguarda a confirmação do pagamento.');
      }
      if (current.status === 'pending') {
        if (current.checkout_url) return sendJson(ctx.res, 200, { checkoutUrl: current.checkout_url });
        throw new HttpError(409, 'Já existe um pagamento pendente. Atualize a página e tente novamente.');
      }
      if (!config.mercadoPago.accessToken?.trim() || !config.mercadoPago.webhookSecret?.trim()) {
        throw new HttpError(503, 'A cobrança ainda não está configurada.', undefined, 'BILLING_NOT_CONFIGURED');
      }

      const remote = await createMercadoPagoSubscription(config.mercadoPago, user);
      if (remote.externalReference !== user.id) {
        throw new HttpError(502, 'O Mercado Pago retornou uma assinatura inesperada.');
      }
      const saved = await saveBillingSubscription(user.id, remote, { source: 'checkout' });
      if (!saved) throw new HttpError(409, 'Não foi possível iniciar outra assinatura enquanto existe uma ativa.');
      sendJson(ctx.res, 201, { checkoutUrl: remote.initPoint });
    } catch (error) {
      if (error instanceof MercadoPagoError) throw mercadoPagoHttpError(error);
      throw error;
    } finally {
      billingCheckoutsInFlight.delete(user.id);
    }
  };

  const cancelBillingSubscription: Handler = async (ctx) => {
    const user = requireUser(ctx);
    if (!limits.billingCancel.hit(user.id)) {
      throw new HttpError(429, 'Muitas solicitações de cancelamento. Tente novamente mais tarde.');
    }
    const rows = await db.query<{
      provider_subscription_id: string;
      status: BillingStatus;
      current_period_end: string | null;
    }>('SELECT provider_subscription_id, status, current_period_end FROM billing_subscriptions WHERE user_id = ?', [user.id]);
    const current = rows[0];
    if (!current || (current.status !== 'pending' && current.status !== 'authorized')) {
      throw new HttpError(409, 'Não há uma assinatura ativa ou pendente para cancelar.');
    }
    if (!config.mercadoPago.accessToken?.trim() || !config.mercadoPago.webhookSecret?.trim()) {
      throw new HttpError(503, 'A cobrança ainda não está configurada.', undefined, 'BILLING_NOT_CONFIGURED');
    }

    try {
      const remote = await cancelMercadoPagoSubscription(config.mercadoPago, current.provider_subscription_id);
      if (remote.externalReference !== user.id || remote.id !== current.provider_subscription_id) {
        throw new HttpError(502, 'O Mercado Pago retornou uma assinatura inesperada.');
      }
      const saved = await saveBillingSubscription(user.id, remote, { source: 'webhook' });
      if (!saved) throw new HttpError(409, 'A assinatura mudou durante o cancelamento. Atualize a página.');
      const end = current.current_period_end;
      const plan = effectiveAssistantPlan('free', { status: 'cancelled', currentPeriodEnd: end }, new Date());
      sendJson(ctx.res, 200, { status: 'cancelled', plan, currentPeriodEnd: end });
    } catch (error) {
      if (error instanceof MercadoPagoError) throw mercadoPagoHttpError(error);
      throw error;
    }
  };

  const mercadoPagoWebhook: Handler = async (ctx) => {
    const secret = config.mercadoPago.webhookSecret?.trim();
    if (!secret || !config.mercadoPago.accessToken?.trim()) {
      throw new HttpError(503, 'Webhook de cobrança não configurado.', undefined, 'BILLING_NOT_CONFIGURED');
    }

    const url = new URL(ctx.req.url ?? '/', 'http://localhost');
    const dataId = url.searchParams.get('data.id') ?? url.searchParams.get('data_id') ?? undefined;
    const signature = ctx.req.headers['x-signature'];
    const requestId = ctx.req.headers['x-request-id'];
    if (
      !verifyMercadoPagoWebhookSignature({
        signature: Array.isArray(signature) ? signature[0] : signature,
        requestId: Array.isArray(requestId) ? requestId[0] : requestId,
        dataId,
        secret,
      })
    ) {
      throw new HttpError(401, 'Assinatura do webhook inválida.');
    }
    if (!dataId) throw new HttpError(400, 'Identificador do evento ausente.');

    const payload = await readJson(ctx.req, SMALL_BODY);
    const body = typeof payload === 'object' && payload !== null ? (payload as Record<string, unknown>) : {};
    const eventType = url.searchParams.get('type') ?? url.searchParams.get('topic') ??
      (typeof body.type === 'string' ? body.type : typeof body.topic === 'string' ? body.topic : '');
    if (eventType !== 'subscription_preapproval' && eventType !== 'subscription_authorized_payment') {
      return sendEmpty(ctx.res, 200);
    }

    try {
      const authorizedPayment =
        eventType === 'subscription_authorized_payment'
          ? await getMercadoPagoAuthorizedPayment(config.mercadoPago, dataId)
          : null;
      const subscriptionId = authorizedPayment?.subscriptionId ?? dataId;
      const remote = await getMercadoPagoSubscription(config.mercadoPago, subscriptionId);
      const userId = remote.externalReference;
      if (!userId || remote.id !== subscriptionId) return sendEmpty(ctx.res, 200);
      const users = await db.query<{ id: string }>('SELECT id FROM users WHERE id = ?', [userId]);
      if (!users[0]) return sendEmpty(ctx.res, 200);
      const paymentConfirmed = authorizedPayment?.paymentStatus === 'approved';
      if (paymentConfirmed && !remote.nextPaymentAt) {
        throw new MercadoPagoError('A assinatura não retornou a próxima data de cobrança.');
      }
      await saveBillingSubscription(userId, remote, { source: 'webhook', paymentConfirmed });
      sendEmpty(ctx.res, 200);
    } catch (error) {
      if (error instanceof MercadoPagoError) throw mercadoPagoHttpError(error);
      throw error;
    }
  };

  /* ---------------- Rotas ---------------- */

  const ID = '([A-Za-z0-9-]{1,64})';
  const routes: Array<[method: string, pattern: RegExp, handler: Handler]> = [
    ['POST', /^\/api\/auth\/register$/, register],
    ['POST', /^\/api\/auth\/login$/, login],
    ['POST', /^\/api\/auth\/logout$/, logout],
    ['POST', /^\/api\/auth\/verify-email$/, verifyEmail],
    ['POST', /^\/api\/auth\/resend-verification$/, resendVerification],
    ['POST', /^\/api\/auth\/password-reset\/request$/, requestPasswordReset],
    ['POST', /^\/api\/auth\/password-reset$/, resetPassword],
    ['GET', /^\/api\/auth\/me$/, me],
    ['PATCH', /^\/api\/auth\/me$/, updateMe],
    ['DELETE', /^\/api\/auth\/me$/, deleteMe],
    ['POST', /^\/api\/assistant$/, assistant],
    ['GET', /^\/api\/assistant\/usage$/, assistantUsage],
    ['GET', /^\/api\/billing\/status$/, billingStatus],
    ['POST', /^\/api\/billing\/checkout$/, createBillingCheckout],
    ['POST', /^\/api\/billing\/cancel$/, cancelBillingSubscription],
    ['POST', /^\/api\/webhooks\/mercadopago$/, mercadoPagoWebhook],
  ];
  for (const name of Object.keys(ENTITIES) as EntityName[]) {
    const c = collection(name);
    routes.push(
      ['GET', new RegExp(`^/api/${name}$`), c.list],
      ['POST', new RegExp(`^/api/${name}$`), c.create],
      ['DELETE', new RegExp(`^/api/${name}$`), c.clear],
      ['POST', new RegExp(`^/api/${name}/bulk$`), c.bulk],
      ['DELETE', new RegExp(`^/api/${name}/demo$`), c.removeDemo],
      ['PUT', new RegExp(`^/api/${name}/${ID}$`), c.update],
      ['DELETE', new RegExp(`^/api/${name}/${ID}$`), c.remove],
    );
  }

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    try {
      const path = new URL(req.url ?? '/', 'http://localhost').pathname;
      const method = req.method ?? 'GET';

      if (path === '/api/health') {
        await db.query('SELECT 1 AS ok');
        return sendJson(res, 200, { ok: true, database: db.dialect });
      }

      const matching = routes.filter(([, pattern]) => pattern.test(path));
      if (matching.length === 0) throw new HttpError(404, 'Rota não encontrada.');
      const route = matching.find(([m]) => m === method);
      if (!route) throw new HttpError(405, 'Método não permitido.');

      // CSRF: navegadores não enviam cabeçalhos personalizados entre sites sem CORS (que não habilitamos).
      const isMercadoPagoWebhook = method === 'POST' && path === '/api/webhooks/mercadopago';
      if (method !== 'GET' && !isMercadoPagoWebhook && req.headers[CSRF_HEADER] !== '1') {
        throw new HttpError(403, 'Requisição bloqueada.');
      }

      const token = parseCookies(req.headers.cookie)[SESSION_COOKIE] ?? null;
      const user = token ? await findSessionUser(db, token) : null;
      const params = route[1].exec(path)!.slice(1);
      await route[2]({ req, res, params, user, token });
    } catch (error) {
      if (error instanceof HttpError) {
        return sendJson(res, error.status, {
          error: error.message,
          ...(error.fields ? { fields: error.fields } : {}),
          ...(error.code ? { code: error.code } : {}),
        });
      }
      console.error('[api] erro inesperado:', error);
      if (!res.headersSent) sendJson(res, 500, { error: 'Erro interno. Tente novamente.' });
    }
  }

  return {
    handle,
    stop() {
      clearInterval(cleanup);
      for (const limiter of Object.values(limits)) limiter.stop();
    },
  };
}

export type Api = ReturnType<typeof createApi>;
