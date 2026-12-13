import type { CreditCard } from '@/domain/types';
import { creditCardSchema } from '@/domain/schemas';
import { EntityService } from './entityService';
import { LocalStorageCollection } from './storage/localStorageStore';

export const cardService = new EntityService<CreditCard>(
  new LocalStorageCollection<CreditCard>('cards', creditCardSchema),
);
