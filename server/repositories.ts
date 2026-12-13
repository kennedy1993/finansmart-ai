import { randomUUID } from 'node:crypto';
import type { Queryable, Row, SqlParam } from './db/index.ts';
import { HttpError } from './http.ts';

/**
 * Repositório genérico das coleções do usuário (transações, metas, cartões).
 * Toda consulta filtra por `user_id`: um usuário nunca enxerga nem altera dados de outro.
 */

type Kind = 'text' | 'optionalText' | 'money' | 'int';
interface FieldDef {
  field: string;
  column: string;
  kind: Kind;
}

export interface EntityDef {
  table: 'transactions' | 'goals' | 'cards';
  fields: FieldDef[];
  orderBy: string;
  /** Teto por usuário, para conter abuso. */
  maxPerUser: number;
}

const f = (field: string, column: string, kind: Kind): FieldDef => ({ field, column, kind });

export const ENTITIES = {
  transactions: {
    table: 'transactions',
    orderBy: 'occurred_on DESC, created_at DESC',
    maxPerUser: 50_000,
    fields: [
      f('description', 'description', 'text'),
      f('amount', 'amount_cents', 'money'),
      f('type', 'type', 'text'),
      f('category', 'category', 'text'),
      f('date', 'occurred_on', 'text'),
      f('paymentMethod', 'payment_method', 'text'),
      f('notes', 'notes', 'optionalText'),
    ],
  },
  goals: {
    table: 'goals',
    orderBy: 'created_at ASC',
    maxPerUser: 200,
    fields: [
      f('name', 'name', 'text'),
      f('description', 'description', 'optionalText'),
      f('targetAmount', 'target_cents', 'money'),
      f('currentAmount', 'current_cents', 'money'),
      f('deadline', 'deadline', 'optionalText'),
    ],
  },
  cards: {
    table: 'cards',
    orderBy: 'created_at ASC',
    maxPerUser: 50,
    fields: [
      f('name', 'name', 'text'),
      f('brand', 'brand', 'text'),
      f('theme', 'theme', 'text'),
      f('limit', 'limit_cents', 'money'),
      f('usedLimit', 'used_cents', 'money'),
      f('closingDay', 'closing_day', 'int'),
      f('dueDay', 'due_day', 'int'),
    ],
  },
} satisfies Record<string, EntityDef>;

export type EntityName = keyof typeof ENTITIES;
type Input = Record<string, unknown> & { isDemo?: boolean };
type Entity = Record<string, unknown> & { id: string; createdAt: string; updatedAt: string; isDemo?: boolean };

function toColumn(kind: Kind, value: unknown): SqlParam {
  if (value === undefined || value === null) return null;
  switch (kind) {
    case 'money':
      return Math.round(Number(value) * 100);
    case 'int':
      return Number(value);
    default:
      return String(value);
  }
}

function fromRow(def: EntityDef, row: Row): Entity {
  const entity: Entity = {
    id: String(row.id),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
  // PostgreSQL devolve BOOLEAN como true/false; SQLite como 1/0.
  if (row.is_demo === true || row.is_demo === 1 || row.is_demo === 1n) entity.isDemo = true;
  for (const { field, column, kind } of def.fields) {
    const value = row[column];
    if (value === null || value === undefined) continue;
    // BIGINT chega como string no PostgreSQL.
    entity[field] = kind === 'money' ? Number(value) / 100 : kind === 'int' ? Number(value) : String(value);
  }
  return entity;
}

export function createEntityRepository(def: EntityDef) {
  const columns = def.fields.map((x) => x.column);
  const values = (input: Input) => def.fields.map((x) => toColumn(x.kind, input[x.field]));

  async function count(db: Queryable, userId: string): Promise<number> {
    const rows = await db.query<{ n: unknown }>(`SELECT COUNT(*) AS n FROM ${def.table} WHERE user_id = ?`, [userId]);
    return Number(rows[0]?.n ?? 0);
  }

  async function insert(db: Queryable, userId: string, input: Input): Promise<Entity> {
    const now = new Date().toISOString();
    const cols = ['id', 'user_id', ...columns, 'is_demo', 'created_at', 'updated_at'];
    const params: SqlParam[] = [randomUUID(), userId, ...values(input), input.isDemo === true, now, now];
    const rows = await db.query(
      `INSERT INTO ${def.table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) RETURNING *`,
      params,
    );
    return fromRow(def, rows[0]!);
  }

  return {
    async list(db: Queryable, userId: string): Promise<Entity[]> {
      const rows = await db.query(`SELECT * FROM ${def.table} WHERE user_id = ? ORDER BY ${def.orderBy}`, [userId]);
      return rows.map((row) => fromRow(def, row));
    },

    async create(db: Queryable, userId: string, input: Input): Promise<Entity> {
      if ((await count(db, userId)) >= def.maxPerUser) throw new HttpError(409, 'Limite de registros atingido.');
      return insert(db, userId, input);
    },

    async createMany(db: Queryable, userId: string, inputs: Input[]): Promise<Entity[]> {
      if ((await count(db, userId)) + inputs.length > def.maxPerUser) {
        throw new HttpError(409, 'Limite de registros atingido.');
      }
      const created: Entity[] = [];
      for (const input of inputs) created.push(await insert(db, userId, input));
      return created;
    },

    async update(db: Queryable, userId: string, id: string, input: Input): Promise<Entity> {
      const sets = [...columns.map((c) => `${c} = ?`), 'is_demo = ?', 'updated_at = ?'];
      const rows = await db.query(
        `UPDATE ${def.table} SET ${sets.join(', ')} WHERE id = ? AND user_id = ? RETURNING *`,
        [...values(input), input.isDemo === true, new Date().toISOString(), id, userId],
      );
      if (!rows[0]) throw new HttpError(404, 'Registro não encontrado. Ele pode ter sido excluído.');
      return fromRow(def, rows[0]);
    },

    async remove(db: Queryable, userId: string, id: string): Promise<void> {
      const removed = await db.run(`DELETE FROM ${def.table} WHERE id = ? AND user_id = ?`, [id, userId]);
      if (removed === 0) throw new HttpError(404, 'Registro não encontrado. Ele pode ter sido excluído.');
    },

    removeDemo(db: Queryable, userId: string): Promise<number> {
      return db.run(`DELETE FROM ${def.table} WHERE user_id = ? AND is_demo = ?`, [userId, true]);
    },

    clear(db: Queryable, userId: string): Promise<number> {
      return db.run(`DELETE FROM ${def.table} WHERE user_id = ?`, [userId]);
    },
  };
}
