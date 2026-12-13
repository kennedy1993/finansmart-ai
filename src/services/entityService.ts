import type { BaseEntity, EntityInput } from '@/domain/types';
import type { CollectionStore } from './storage/types';

/** Serviço CRUD genérico. Id e datas são gerados pelo servidor. */
export class EntityService<T extends BaseEntity> {
  protected readonly store: CollectionStore<T>;

  constructor(store: CollectionStore<T>) {
    this.store = store;
  }

  list(): Promise<T[]> {
    return this.store.list();
  }

  create(input: EntityInput<T>): Promise<T> {
    return this.store.create(input);
  }

  createMany(inputs: Array<EntityInput<T>>): Promise<T[]> {
    return this.store.createMany(inputs);
  }

  /** Envia o registro completo (estado atual + alterações). */
  update(current: T, changes: EntityInput<T>): Promise<T> {
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = { ...current, ...changes };
    return this.store.update(current.id, rest as unknown as EntityInput<T>);
  }

  remove(id: string): Promise<void> {
    return this.store.remove(id);
  }

  removeDemo(): Promise<number> {
    return this.store.removeDemo();
  }

  clear(): Promise<void> {
    return this.store.clear();
  }
}
