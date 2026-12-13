import type { Goal } from '@/domain/types';
import { goalSchema } from '@/domain/schemas';
import { EntityService } from './entityService';
import { LocalStorageCollection } from './storage/localStorageStore';

export const goalService = new EntityService<Goal>(new LocalStorageCollection<Goal>('goals', goalSchema));
