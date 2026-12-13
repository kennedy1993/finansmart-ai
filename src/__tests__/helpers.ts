import type { Transaction, TransactionInput } from '@/domain/types';

let seq = 0;
export function tx(input: Partial<TransactionInput> & Pick<TransactionInput, 'amount' | 'date'>): Transaction {
  seq += 1;
  return {
    id: `t${seq}`,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    description: 'Teste',
    type: 'expense',
    category: 'outros',
    paymentMethod: 'pix',
    ...input,
  };
}
