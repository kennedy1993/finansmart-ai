import { createApi, type ApiConfig } from './api.ts';
import { createDatabase, migrate } from './db/index.ts';
import type { BrevoConfig } from './email/brevo.ts';
import type { MercadoPagoConfig } from './billing/mercadoPago.ts';

export type Env = Record<string, string | undefined>;

/** Lê a configuração do servidor a partir das variáveis de ambiente. */
export function configFromEnv(env: Env) {
  const cookie = (env.COOKIE_SECURE ?? 'auto').toLowerCase();
  const defaultPort = Number(env.PORT) || (env.DATABASE_URL?.trim() ? 3000 : 5173);
  const publicUrl = new URL(env.APP_BASE_URL?.trim() || `http://localhost:${defaultPort}`);
  if (!['http:', 'https:'].includes(publicUrl.protocol) || publicUrl.pathname !== '/' || publicUrl.search || publicUrl.hash) {
    throw new Error('APP_BASE_URL deve ser uma origem HTTP(S), sem caminho, query ou fragmento.');
  }
  if (publicUrl.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(publicUrl.hostname)) {
    throw new Error('APP_BASE_URL deve usar HTTPS fora do ambiente local.');
  }
  const email: BrevoConfig = {
    apiKey: env.BREVO_API_KEY,
    from: env.EMAIL_FROM,
    appBaseUrl: publicUrl.origin,
  };
  const mercadoPago: MercadoPagoConfig = {
    accessToken: env.MERCADOPAGO_ACCESS_TOKEN,
    webhookSecret: env.MERCADOPAGO_WEBHOOK_SECRET,
    appBaseUrl: publicUrl.origin,
  };
  const api: ApiConfig = {
    groq: { GROQ_API_KEY: env.GROQ_API_KEY, GROQ_MODEL: env.GROQ_MODEL },
    email,
    mercadoPago,
    trustProxy: env.TRUST_PROXY === 'true',
    cookieSecure: cookie === 'true' ? true : cookie === 'false' ? false : 'auto',
    assistantRateLimitPerMin: Number(env.RATE_LIMIT_PER_MIN) || 20,
    registerRateLimitPerHour: Number(env.REGISTER_RATE_LIMIT_PER_HOUR) || 10,
  };
  return {
    databaseUrl: env.DATABASE_URL?.trim() || undefined,
    sqlitePath: env.SQLITE_PATH?.trim() || 'data/finansmart.db',
    api,
  };
}

/** Conecta ao banco, aplica migrações e monta a API. Usado pelo servidor de produção, pelo Vite (dev) e pelos testes. */
export async function createBackend(env: Env) {
  const config = configFromEnv(env);
  const db = await createDatabase(config);
  const applied = await migrate(db);
  const api = createApi(db, config.api);
  return {
    db,
    api,
    applied,
    config,
    async close() {
      api.stop();
      await db.close();
    },
  };
}

export type Backend = Awaited<ReturnType<typeof createBackend>>;
