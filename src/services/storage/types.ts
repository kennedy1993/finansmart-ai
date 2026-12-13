import type { BaseEntity, EntityInput } from '@/domain/types';

/**
 * Contrato de persistência de uma coleção do usuário.
 * A implementação atual (`ApiCollection`) conversa com o backend; o servidor
 * gera id e datas e garante que cada usuário só acesse os próprios registros.
 */
export interface CollectionStore<T extends BaseEntity> {
  list(): Promise<T[]>;
  create(input: EntityInput<T>): Promise<T>;
  createMany(inputs: Array<EntityInput<T>>): Promise<T[]>;
  update(id: string, input: EntityInput<T>): Promise<T>;
  remove(id: string): Promise<void>;
  /** Remove apenas os registros de demonstração. Retorna quantos foram removidos. */
  removeDemo(): Promise<number>;
  clear(): Promise<void>;
}

/** Armazenamento de valores simples no navegador (ex.: histórico do chat). */
export interface KeyValueStore {
  get<V>(key: string, fallback: V): V;
  set<V>(key: string, value: V): void;
  remove(key: string): void;
}
