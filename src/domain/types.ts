export type TransactionType = 'income' | 'expense';

export type CategoryId =
  | 'moradia'
  | 'alimentacao'
  | 'transporte'
  | 'saude'
  | 'educacao'
  | 'lazer'
  | 'tecnologia'
  | 'compras'
  | 'salario'
  | 'investimentos'
  | 'outros';

export type PaymentMethod = 'pix' | 'debito' | 'credito' | 'dinheiro' | 'boleto' | 'transferencia';

/** Data no formato ISO local `AAAA-MM-DD` (sem fuso horário). */
export type ISODate = string;

/** Base comum a todos os registros persistidos. */
export interface BaseEntity {
  id: string;
  createdAt: string;
  updatedAt: string;
  /** Registros gerados pelo modo demonstração. Podem ser removidos em lote. */
  isDemo?: boolean;
}

export interface Transaction extends BaseEntity {
  description: string;
  /** Sempre positivo. O sinal é dado por `type`. */
  amount: number;
  type: TransactionType;
  category: CategoryId;
  date: ISODate;
  paymentMethod: PaymentMethod;
  notes?: string;
}

export interface Goal extends BaseEntity {
  name: string;
  description?: string;
  targetAmount: number;
  currentAmount: number;
  deadline?: ISODate;
}

export type CardBrand = 'visa' | 'mastercard' | 'elo' | 'amex' | 'hipercard';
export type CardTheme = 'violet' | 'ocean' | 'graphite' | 'emerald' | 'sunset';

/** Cartão de crédito: nunca armazenamos número, CVV ou dados bancários. */
export interface CreditCard extends BaseEntity {
  name: string;
  brand: CardBrand;
  limit: number;
  usedLimit: number;
  closingDay: number;
  dueDay: number;
  theme: CardTheme;
}

export type EntityInput<T extends BaseEntity> = Omit<T, keyof BaseEntity> & { isDemo?: boolean };
export type TransactionInput = EntityInput<Transaction>;
export type GoalInput = EntityInput<Goal>;
export type CreditCardInput = EntityInput<CreditCard>;

export interface UserProfile {
  name: string;
}
