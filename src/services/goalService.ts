import type { Goal } from '@/domain/types';
import { goalSchema } from '@/domain/schemas';
import { EntityService } from './entityService';
import { ApiCollection } from './storage/apiCollection';

export const goalService = new EntityService<Goal>(new ApiCollection<Goal>('/api/goals', goalSchema));
