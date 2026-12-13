import {
  Briefcase,
  Bus,
  Clapperboard,
  GraduationCap,
  HeartPulse,
  House,
  Laptop,
  type LucideIcon,
  Package,
  ShoppingBag,
  TrendingUp,
  UtensilsCrossed,
} from 'lucide-react';
import type { CategoryId, PaymentMethod, TransactionType } from './types';

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  icon: LucideIcon;
  /** Tipos de transação em que a categoria faz sentido. */
  types: TransactionType[];
  /** Despesas consideradas essenciais (usadas nas recomendações de corte). */
  essential?: boolean;
}

export const CATEGORIES: Record<CategoryId, CategoryMeta> = {
  moradia: { id: 'moradia', label: 'Moradia', icon: House, types: ['expense'], essential: true },
  alimentacao: { id: 'alimentacao', label: 'Alimentação', icon: UtensilsCrossed, types: ['expense'], essential: true },
  transporte: { id: 'transporte', label: 'Transporte', icon: Bus, types: ['expense'], essential: true },
  saude: { id: 'saude', label: 'Saúde', icon: HeartPulse, types: ['expense'], essential: true },
  educacao: { id: 'educacao', label: 'Educação', icon: GraduationCap, types: ['expense'], essential: true },
  lazer: { id: 'lazer', label: 'Lazer', icon: Clapperboard, types: ['expense'] },
  tecnologia: { id: 'tecnologia', label: 'Tecnologia', icon: Laptop, types: ['expense'] },
  compras: { id: 'compras', label: 'Compras', icon: ShoppingBag, types: ['expense'] },
  salario: { id: 'salario', label: 'Salário', icon: Briefcase, types: ['income'] },
  investimentos: { id: 'investimentos', label: 'Investimentos', icon: TrendingUp, types: ['income', 'expense'] },
  outros: { id: 'outros', label: 'Outros', icon: Package, types: ['income', 'expense'] },
};

export const CATEGORY_LIST = Object.values(CATEGORIES);

export function categoriesFor(type: TransactionType): CategoryMeta[] {
  return CATEGORY_LIST.filter((c) => c.types.includes(type));
}

export const PAYMENT_METHODS: Record<PaymentMethod, string> = {
  pix: 'Pix',
  debito: 'Cartão de débito',
  credito: 'Cartão de crédito',
  dinheiro: 'Dinheiro',
  boleto: 'Boleto',
  transferencia: 'Transferência',
};

export const TYPE_LABEL: Record<TransactionType, string> = {
  income: 'Receita',
  expense: 'Despesa',
};
