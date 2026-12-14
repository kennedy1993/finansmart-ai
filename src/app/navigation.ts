import {
  ArrowLeftRight,
  BookOpen,
  ChartColumn,
  CreditCard,
  Crown,
  LayoutDashboard,
  type LucideIcon,
  Settings,
  Sparkles,
  Target,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Aparece na barra inferior do mobile. */
  mobile?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, mobile: true },
  { to: '/transacoes', label: 'Transações', icon: ArrowLeftRight, mobile: true },
  { to: '/assistente', label: 'Assistente IA', icon: Sparkles, mobile: true },
  { to: '/metas', label: 'Metas', icon: Target, mobile: true },
  { to: '/cartoes', label: 'Cartões', icon: CreditCard },
  { to: '/relatorios', label: 'Relatórios', icon: ChartColumn },
  { to: '/educacao', label: 'Educação financeira', icon: BookOpen },
  { to: '/planos', label: 'Planos', icon: Crown },
  { to: '/configuracoes', label: 'Configurações', icon: Settings },
];
