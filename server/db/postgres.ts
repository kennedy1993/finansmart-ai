import { readFileSync } from 'node:fs';
import pg from 'pg';
import type { Database, Queryable, Row, SqlParam } from './types.ts';

const HEROKU_CA_BUNDLE = '/usr/lib/ssl/certs/ca-certificates.crt';

/** Converte `?` em `$1, $2...` (o SQL da aplicação não usa `?` dentro de literais). */
function toPgPlaceholders(sql: string): string {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

function wrap(client: pg.Pool | pg.PoolClient): Queryable {
  return {
    async query<R extends Row = Row>(sql: string, params: SqlParam[] = []) {
      const result = await client.query(toPgPlaceholders(sql), params);
      return result.rows as R[];
    },
    async run(sql: string, params: SqlParam[] = []) {
      const result = await client.query(toPgPlaceholders(sql), params);
      return result.rowCount ?? 0;
    },
  };
}

/** PostgreSQL (produção). `connectionString` no formato postgres://usuario:senha@host:5432/banco */
export function createPostgresDatabase(connectionString: string): Database {
  const ssl = process.env.DYNO
    ? { ca: readFileSync(HEROKU_CA_BUNDLE, 'utf8'), rejectUnauthorized: true }
    : undefined;
  const pool = new pg.Pool({ connectionString, max: 10, idleTimeoutMillis: 30_000, ssl });
  pool.on('error', (error) => console.error('[db] erro em conexão ociosa do PostgreSQL:', error.message));

  return {
    dialect: 'postgres',
    ...wrap(pool),
    async transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn(wrap(client));
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    },
    async close() {
      await pool.end();
    },
  };
}
