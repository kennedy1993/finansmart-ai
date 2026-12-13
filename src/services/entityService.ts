import type { BaseEntity, EntityInput } from '@/domain/types';
import { createId } from '@/utils/id';
import type { CollectionStore } from './storage/types';

/** Serviço CRUD genérico: gera id e carimbos de data, delega a persistência ao store. */
export class EntityService<T extends BaseEntity> {
  protected readonly store: CollectionStore<T>;

  constructor(store: CollectionStore<T>) {
    this.store = store;
  }

  list(): Promise<T[]> {
    return this.store.list();
  }

  create(input: EntityInput<T>): Promise<T> {
    const now = new Date().toISOString();
    const entity = { ...input, id: createId(), createdAt: now, updatedAt: now } as T;
    return this.store.insert(entity);
  }

  createMany(inputs: Array<EntityInput<T>>): Promise<void> {
    const now = new Date().toISOString();
    return this.store.insertMany(inputs.map((input) => ({ ...input, id: createId(), createdAt: now, updatedAt: now }) as T));
  }

  update(current: T, changes: EntityInput<T>): Promise<T> {
    const updated = { ...current, ...changes, id: current.id, createdAt: current.createdAt, updatedAt: new Date().toISOString() };
    return this.store.update(current.id, updated);
  }

  remove(id: string): Promise<void> {
    return this.store.remove(id);
  }

  removeDemo(): Promise<number> {
    return this.store.removeWhere((item) => item.isDemo === true);
  }

  clear(): Promise<void> {
    return this.store.clear();
  }
}
