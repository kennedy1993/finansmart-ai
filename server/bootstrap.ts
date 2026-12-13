import { createApi, type ApiConfig } from './api.ts';
import { createDatabase, migrate } from './db/index.ts';

export type Env = Record<string, string | undefined>;

/** Lê a configuração do servidor a partir das variáveis de ambiente. */
export function configFromEnv(env: Env) {
  const cookie = (env.COOKIE_SECURE ?? 'auto').toLowerCase();
  const api: ApiConfig = {
    groq: { GROQ_API_KEY: env.GROQ_API_KEY, GROQ_MODEL: env.GROQ_MODEL },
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
