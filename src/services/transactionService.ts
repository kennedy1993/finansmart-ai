import type { Transaction, TransactionInput } from '@/domain/types';
import { transactionSchema } from '@/domain/schemas';
import { EntityService } from './entityService';
import { LocalStorageCollection } from './storage/localStorageStore';

class TransactionService extends EntityService<Transaction> {
  /**
   * Procura um lançamento idêntico (mesma descrição, valor, tipo e data).
   * Usado para avisar o usuário antes de criar um possível registro duplicado.
   */
  findDuplicate(all: Transaction[], input: TransactionInput, ignoreId?: string): Transaction | undefined {
    const desc = input.description.trim().toLowerCase();
    return all.find(
      (t) =>
        t.id !== ignoreId &&
        t.type === input.type &&
        t.date === input.date &&
        t.amount === input.amount &&
        t.description.trim().toLowerCase() === desc,
    );
  }
}

export const transactionService = new TransactionService(
  new LocalStorageCollection<Transaction>('transactions', transactionSchema),
);
