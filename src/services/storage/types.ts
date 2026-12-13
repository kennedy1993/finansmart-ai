import type { BaseEntity } from '@/domain/types';

/**
 * Contrato de persistência de uma coleção.
 * A implementação atual usa LocalStorage; trocar por Supabase (ou outra API)
 * exige apenas uma nova classe que implemente esta interface.
 */
export interface CollectionStore<T extends BaseEntity> {
  list(): Promise<T[]>;
  insert(item: T): Promise<T>;
  insertMany(items: T[]): Promise<void>;
  update(id: string, item: T): Promise<T>;
  remove(id: string): Promise<void>;
  removeWhere(predicate: (item: T) => boolean): Promise<number>;
  clear(): Promise<void>;
}

/** Armazenamento de valores simples (perfil, preferências, histórico do chat). */
export interface KeyValueStore {
  get<V>(key: string, fallback: V): V;
  set<V>(key: string, value: V): void;
  remove(key: string): void;
}

export class StorageError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'StorageError';
  }
}
