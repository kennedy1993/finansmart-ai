/** Valores aceitos como parâmetro de SQL (iguais nos dois bancos). */
export type SqlParam = string | number | boolean | null;
export type Row = Record<string, unknown>;

/**
 * Operações básicas. O SQL usa `?` como placeholder nos dois bancos;
 * o driver do PostgreSQL converte para `$1, $2...`.
 */
export interface Queryable {
  /** Executa e devolve as linhas (SELECT ou ... RETURNING). */
  query<R extends Row = Row>(sql: string, params?: SqlParam[]): Promise<R[]>;
  /** Executa e devolve a quantidade de linhas afetadas. */
  run(sql: string, params?: SqlParam[]): Promise<number>;
}

export type Dialect = 'postgres' | 'sqlite';

export interface Database extends Queryable {
  readonly dialect: Dialect;
  /** Executa `fn` dentro de uma transação (COMMIT no sucesso, ROLLBACK no erro). */
  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
