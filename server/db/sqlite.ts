import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { Database, Queryable, Row, SqlParam } from './types.ts';

/** O SQLite não tem tipo booleano: grava 1/0. */
const toSqlite = (p: SqlParam): SQLInputValue => (typeof p === 'boolean' ? (p ? 1 : 0) : p);

/**
 * SQLite 3 embutido no Node (`node:sqlite`), sem dependência nativa.
 * Usado no desenvolvimento local (arquivo em `data/`) e nos testes (`:memory:`).
 */
export function createSqliteDatabase(path: string): Database {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  if (path !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');

  const q: Queryable = {
    async query<R extends Row = Row>(sql: string, params: SqlParam[] = []) {
      return db.prepare(sql).all(...params.map(toSqlite)) as unknown as R[];
    },
    async run(sql: string, params: SqlParam[] = []) {
      return Number(db.prepare(sql).run(...params.map(toSqlite)).changes);
    },
  };

  // Conexão única: as transações são enfileiradas para nunca se sobreporem.
  let queue: Promise<unknown> = Promise.resolve();

  return {
    dialect: 'sqlite',
    ...q,
    transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T> {
      const run = async () => {
        db.exec('BEGIN');
        try {
          const result = await fn(q);
          db.exec('COMMIT');
          return result;
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      };
      const result = queue.then(run, run);
      queue = result.catch(() => undefined);
      return result;
    },
    async close() {
      if (db.isOpen) db.close();
    },
  };
}
