import type { z } from 'zod';
import type { BaseEntity } from '@/domain/types';
import { type CollectionStore, type KeyValueStore, StorageError } from './types';

const PREFIX = 'finansmart:v1:';

function readRaw(key: string): unknown {
  const raw = window.localStorage.getItem(PREFIX + key);
  if (raw === null) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function writeRaw(key: string, value: unknown) {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch (error) {
    throw new StorageError('Não foi possível salvar os dados no navegador (armazenamento cheio ou bloqueado).', {
      cause: error,
    });
  }
}

/**
 * Coleção persistida no LocalStorage. Cada item lido é validado com Zod:
 * registros corrompidos são descartados em vez de quebrar a aplicação.
 */
export class LocalStorageCollection<T extends BaseEntity> implements CollectionStore<T> {
  private readonly key: string;
  private readonly schema: z.ZodType<T>;

  constructor(key: string, schema: z.ZodType<T>) {
    this.key = key;
    this.schema = schema;
  }

  private readAll(): T[] {
    const data = readRaw(this.key);
    if (!Array.isArray(data)) return [];
    const valid: T[] = [];
    for (const entry of data) {
      const parsed = this.schema.safeParse(entry);
      if (parsed.success) valid.push(parsed.data);
    }
    return valid;
  }

  private writeAll(items: T[]) {
    writeRaw(this.key, items);
  }

  async list(): Promise<T[]> {
    return this.readAll();
  }

  async insert(item: T): Promise<T> {
    const items = this.readAll();
    if (items.some((i) => i.id === item.id)) throw new StorageError('Registro duplicado.');
    this.writeAll([...items, item]);
    return item;
  }

  async insertMany(newItems: T[]): Promise<void> {
    const items = this.readAll();
    const ids = new Set(items.map((i) => i.id));
    this.writeAll([...items, ...newItems.filter((i) => !ids.has(i.id))]);
  }

  async update(id: string, item: T): Promise<T> {
    const items = this.readAll();
    const index = items.findIndex((i) => i.id === id);
    if (index === -1) throw new StorageError('Registro não encontrado. Ele pode ter sido excluído.');
    items[index] = item;
    this.writeAll(items);
    return item;
  }

  async remove(id: string): Promise<void> {
    this.writeAll(this.readAll().filter((i) => i.id !== id));
  }

  async removeWhere(predicate: (item: T) => boolean): Promise<number> {
    const items = this.readAll();
    const kept = items.filter((i) => !predicate(i));
    this.writeAll(kept);
    return items.length - kept.length;
  }

  async clear(): Promise<void> {
    this.writeAll([]);
  }
}

export const localKeyValueStore: KeyValueStore = {
  get<V>(key: string, fallback: V): V {
    const value = readRaw(key);
    return value === undefined ? fallback : (value as V);
  },
  set<V>(key: string, value: V) {
    writeRaw(key, value);
  },
  remove(key: string) {
    window.localStorage.removeItem(PREFIX + key);
  },
};
