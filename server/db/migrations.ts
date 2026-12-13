import type { Database } from './types.ts';

/**
 * Migrações versionadas. O SQL é escrito para funcionar igual no PostgreSQL e no SQLite:
 * - valores monetários em centavos (BIGINT), sem ponto flutuante;
 * - datas como texto ISO (`AAAA-MM-DD` e `toISOString()`), que ordenam corretamente;
 * - BOOLEAN (no SQLite é gravado como 0/1).
 * Nunca altere uma migração já aplicada: crie uma nova.
 */
const MIGRATIONS: Array<{ id: string; statements: string[] }> = [
  {
    id: '001_initial',
    statements: [
      `CREATE TABLE users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL
      )`,
      `CREATE INDEX idx_sessions_user ON sessions(user_id)`,
      `CREATE TABLE transactions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        description TEXT NOT NULL,
        amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
        type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
        category TEXT NOT NULL,
        occurred_on TEXT NOT NULL,
        payment_method TEXT NOT NULL,
        notes TEXT,
        is_demo BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE INDEX idx_transactions_user_date ON transactions(user_id, occurred_on)`,
      `CREATE TABLE goals (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        description TEXT,
        target_cents BIGINT NOT NULL CHECK (target_cents > 0),
        current_cents BIGINT NOT NULL CHECK (current_cents >= 0),
        deadline TEXT,
        is_demo BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE INDEX idx_goals_user ON goals(user_id)`,
      `CREATE TABLE cards (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        brand TEXT NOT NULL,
        theme TEXT NOT NULL,
        limit_cents BIGINT NOT NULL CHECK (limit_cents > 0),
        used_cents BIGINT NOT NULL CHECK (used_cents >= 0),
        closing_day INTEGER NOT NULL CHECK (closing_day BETWEEN 1 AND 31),
        due_day INTEGER NOT NULL CHECK (due_day BETWEEN 1 AND 31),
        is_demo BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE INDEX idx_cards_user ON cards(user_id)`,
    ],
  },
  {
    id: '002_assistant_plans',
    statements: [
      `ALTER TABLE users ADD COLUMN plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro'))`,
      `CREATE TABLE assistant_usage (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        period TEXT NOT NULL,
        count INTEGER NOT NULL CHECK (count >= 0),
        updated_at TEXT NOT NULL,
        PRIMARY KEY (user_id, period)
      )`,
    ],
  },
  {
    id: '003_email_auth_and_legal_acceptance',
    statements: [
      `ALTER TABLE users ADD COLUMN email_verified BOOLEAN NOT NULL DEFAULT TRUE`,
      `CREATE TABLE auth_tokens (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        purpose TEXT NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL
      )`,
      `CREATE INDEX idx_auth_tokens_user_purpose ON auth_tokens(user_id, purpose)`,
      `CREATE TABLE legal_acceptances (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        terms_version TEXT NOT NULL,
        privacy_version TEXT NOT NULL,
        accepted_at TEXT NOT NULL,
        UNIQUE (user_id, terms_version, privacy_version)
      )`,
    ],
  },
  {
    id: '004_mercadopago_subscriptions',
    statements: [
      `CREATE TABLE billing_subscriptions (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        provider_subscription_id TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL CHECK (status IN ('pending', 'authorized', 'paused', 'cancelled', 'expired')),
        checkout_url TEXT,
        next_payment_at TEXT,
        current_period_end TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
    ],
  },
];

/** Aplica as migrações pendentes (idempotente). */
export async function migrate(db: Database): Promise<string[]> {
  await db.run('CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
  return db.transaction(async (tx) => {
    // Evita duas instâncias migrando ao mesmo tempo no PostgreSQL.
    if (db.dialect === 'postgres') await tx.query('SELECT pg_advisory_xact_lock(727274)');
    const done = new Set((await tx.query<{ id: string }>('SELECT id FROM schema_migrations')).map((r) => r.id));
    const applied: string[] = [];
    for (const migration of MIGRATIONS) {
      if (done.has(migration.id)) continue;
      for (const statement of migration.statements) await tx.run(statement);
      await tx.run('INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)', [migration.id, new Date().toISOString()]);
      applied.push(migration.id);
    }
    return applied;
  });
}
