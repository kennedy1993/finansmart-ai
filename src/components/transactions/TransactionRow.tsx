import { Pencil, Trash2 } from 'lucide-react';
import { CATEGORIES, PAYMENT_METHODS } from '@/domain/categories';
import type { Transaction } from '@/domain/types';
import { formatBRL, formatDate } from '@/utils/format';
import { cn } from '@/utils/cn';
import { IconButton } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Feedback';
import { CategoryIcon } from './CategoryIcon';

interface Props {
  transaction: Transaction;
  onEdit?: (t: Transaction) => void;
  onDelete?: (t: Transaction) => void;
  compact?: boolean;
}

export function TransactionRow({ transaction: t, onEdit, onDelete, compact }: Props) {
  const isIncome = t.type === 'income';
  return (
    <li className="group flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-surface-2/70 sm:px-3">
      <CategoryIcon category={t.category} type={t.type} size={compact ? 'sm' : 'md'} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-medium text-ink">{t.description}</p>
          {t.isDemo && !compact && <Badge className="hidden sm:inline-flex">demo</Badge>}
        </div>
        <p className="mt-0.5 truncate text-xs text-ink-subtle">
          {CATEGORIES[t.category].label} · {formatDate(t.date)}
          {!compact && <span className="hidden sm:inline"> · {PAYMENT_METHODS[t.paymentMethod]}</span>}
          {t.notes && !compact && <span className="hidden md:inline"> · {t.notes}</span>}
        </p>
      </div>
      <p className={cn('num shrink-0 text-sm font-semibold', isIncome ? 'text-income-text' : 'text-ink')}>
        <span className="sr-only">{isIncome ? 'Receita de' : 'Despesa de'} </span>
        {isIncome ? '+ ' : '− '}
        {formatBRL(t.amount)}
      </p>
      {(onEdit || onDelete) && (
        <div className="flex shrink-0 gap-0.5 opacity-100 transition sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
          {onEdit && <IconButton icon={Pencil} label={`Editar ${t.description}`} onClick={() => onEdit(t)} />}
          {onDelete && <IconButton icon={Trash2} tone="danger" label={`Excluir ${t.description}`} onClick={() => onDelete(t)} />}
        </div>
      )}
    </li>
  );
}
