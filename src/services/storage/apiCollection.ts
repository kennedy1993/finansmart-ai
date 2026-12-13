import type { z } from 'zod';
import type { BaseEntity, EntityInput } from '@/domain/types';
import { api, ApiError } from '@/services/api/client';
import type { CollectionStore } from './types';

/**
 * Coleção persistida no backend (PostgreSQL em produção, SQLite no desenvolvimento).
 * O que chega do servidor também é validado com Zod antes de entrar no estado do app.
 */
export class ApiCollection<T extends BaseEntity> implements CollectionStore<T> {
  private readonly base: string;
  private readonly schema: z.ZodType<T>;

  constructor(base: string, schema: z.ZodType<T>) {
    this.base = base;
    this.schema = schema;
  }

  private parse(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (!result.success) throw new ApiError(500, 'O servidor devolveu dados em formato inesperado.');
    return result.data;
  }

  async list(): Promise<T[]> {
    const { items } = await api<{ items: unknown[] }>('GET', this.base);
    // Registros inválidos são descartados em vez de quebrar a tela.
    return items.flatMap((item) => {
      const result = this.schema.safeParse(item);
      return result.success ? [result.data] : [];
    });
  }

  async create(input: EntityInput<T>): Promise<T> {
    const { item } = await api<{ item: unknown }>('POST', this.base, { body: input });
    return this.parse(item);
  }

  async createMany(inputs: Array<EntityInput<T>>): Promise<T[]> {
    if (inputs.length === 0) return [];
    const { items } = await api<{ items: unknown[] }>('POST', `${this.base}/bulk`, { body: { items: inputs } });
    return items.map((item) => this.parse(item));
  }

  async update(id: string, input: EntityInput<T>): Promise<T> {
    const { item } = await api<{ item: unknown }>('PUT', `${this.base}/${encodeURIComponent(id)}`, { body: input });
    return this.parse(item);
  }

  async remove(id: string): Promise<void> {
    await api('DELETE', `${this.base}/${encodeURIComponent(id)}`);
  }

  async removeDemo(): Promise<number> {
    const { removed } = await api<{ removed: number }>('DELETE', `${this.base}/demo`);
    return removed;
  }

  async clear(): Promise<void> {
    await api('DELETE', this.base);
  }
}
