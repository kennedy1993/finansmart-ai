import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import type { Database } from './db/index.ts';
import { consumeAssistantQuestion, getAssistantUsage } from './assistantUsage.ts';
import { type AssistantEnv, handleAssistantRequest, MAX_BODY_BYTES } from './assistantHandler.ts';
import { getDummyHash, hashPassword, verifyPassword } from './auth/password.ts';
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
  registerSchema,
  transactionInputSchema,
  updateProfileSchema,
} from './validation.ts';

export interface ApiConfig {
  groq: AssistantEnv;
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
  };

  // Limpeza periódica de sessões expiradas.
  const cleanup = setInterval(() => void deleteExpiredSessions(db).catch(() => undefined), 60 * 60_000);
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

  /* ---------------- Autenticação ---------------- */

  const register: Handler = async (ctx) => {
    if (!limits.register.hit(clientIp(ctx.req, config.trustProxy))) {
      throw new HttpError(429, 'Muitas contas criadas a partir desta rede. Tente mais tarde.');
    }
    const input = parseOr400(registerSchema, await readJson(ctx.req, SMALL_BODY));
    const exists = await db.query('SELECT 1 AS found FROM users WHERE email = ?', [input.email]);
    if (exists.length > 0) throw new HttpError(409, 'Já existe uma conta com este e-mail.', { email: 'Já existe uma conta com este e-mail.' });

    const now = new Date().toISOString();
    const user: PublicUser = { id: randomUUID(), name: input.name, email: input.email, createdAt: now };
    const passwordHash = await hashPassword(input.password);
    const session = await db
      .transaction(async (tx) => {
        await tx.run('INSERT INTO users (id, email, name, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', [
          user.id,
          user.email,
          user.name,
          passwordHash,
          now,
          now,
        ]);
        return createSession(tx, user.id);
      })
      .catch((error: unknown) => {
        // Cadastro simultâneo com o mesmo e-mail: viola o UNIQUE (23505 no PostgreSQL).
        const code = (error as { code?: string }).code;
        if (code === '23505' || /UNIQUE/i.test(String(error))) {
          throw new HttpError(409, 'Já existe uma conta com este e-mail.', { email: 'Já existe uma conta com este e-mail.' });
        }
        throw error;
      });
    setSessionCookie(ctx, session.token);
    sendJson(ctx.res, 201, { user });
  };

  const login: Handler = async (ctx) => {
    const ip = clientIp(ctx.req, config.trustProxy);
    const input = parseOr400(loginSchema, await readJson(ctx.req, SMALL_BODY));
    if (!limits.loginByIp.hit(ip) || !limits.loginByEmail.hit(input.email)) {
      throw new HttpError(429, 'Muitas tentativas de login. Aguarde alguns minutos.');
    }
    const rows = await db.query<{ id: string; name: string; email: string; created_at: string; password_hash: string }>(
      'SELECT id, name, email, created_at, password_hash FROM users WHERE email = ?',
      [input.email],
    );
    const row = rows[0];
    // Mesmo sem conta, calcula um hash para não revelar pelo tempo de resposta se o e-mail existe.
    const valid = await verifyPassword(input.password, row?.password_hash ?? (await getDummyHash()));
    if (!row || !valid) throw new HttpError(401, 'E-mail ou senha incorretos.');

    limits.loginByEmail.reset(input.email);
    const session = await createSession(db, row.id);
    setSessionCookie(ctx, session.token);
    sendJson(ctx.res, 200, { user: { id: row.id, name: row.name, email: row.email, createdAt: row.created_at } });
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

  /* ---------------- Rotas ---------------- */

  const ID = '([A-Za-z0-9-]{1,64})';
  const routes: Array<[method: string, pattern: RegExp, handler: Handler]> = [
    ['POST', /^\/api\/auth\/register$/, register],
    ['POST', /^\/api\/auth\/login$/, login],
    ['POST', /^\/api\/auth\/logout$/, logout],
    ['GET', /^\/api\/auth\/me$/, me],
    ['PATCH', /^\/api\/auth\/me$/, updateMe],
    ['DELETE', /^\/api\/auth\/me$/, deleteMe],
    ['POST', /^\/api\/assistant$/, assistant],
    ['GET', /^\/api\/assistant\/usage$/, assistantUsage],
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
      if (method !== 'GET' && req.headers[CSRF_HEADER] !== '1') {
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
