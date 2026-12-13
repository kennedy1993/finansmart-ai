import type { CreditCard } from '@/domain/types';
import { creditCardSchema } from '@/domain/schemas';
import { EntityService } from './entityService';
import { ApiCollection } from './storage/apiCollection';

export const cardService = new EntityService<CreditCard>(
  new ApiCollection<CreditCard>('/api/cards', creditCardSchema),
);
