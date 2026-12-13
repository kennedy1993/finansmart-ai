import type { Database } from './types.ts';

export type { Database, Queryable, SqlParam, Row } from './types.ts';
export { migrate } from './migrations.ts';

/**
 * Escolhe o banco pela configuração:
 * - `DATABASE_URL` definido → PostgreSQL (produção / Docker);
 * - caso contrário → SQLite no arquivo `sqlitePath` (desenvolvimento) ou `:memory:` (testes).
 * Os drivers são carregados sob demanda para não importar o que não será usado.
 */
export async function createDatabase(opts: { databaseUrl?: string; sqlitePath: string }): Promise<Database> {
  if (opts.databaseUrl) {
    const { createPostgresDatabase } = await import('./postgres.ts');
    return createPostgresDatabase(opts.databaseUrl);
  }
  const { createSqliteDatabase } = await import('./sqlite.ts');
  return createSqliteDatabase(opts.sqlitePath);
}
