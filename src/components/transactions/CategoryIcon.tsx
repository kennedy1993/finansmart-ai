import { CATEGORIES } from '@/domain/categories';
import type { CategoryId, TransactionType } from '@/domain/types';
import { cn } from '@/utils/cn';

export function CategoryIcon({ category, type, size = 'md' }: { category: CategoryId; type: TransactionType; size?: 'sm' | 'md' }) {
  const Icon = CATEGORIES[category].icon;
  return (
    <div
      className={cn(
        'grid shrink-0 place-items-center rounded-xl border',
        size === 'md' ? 'size-10' : 'size-8',
        type === 'income' ? 'border-income/25 bg-income/10 text-income-text' : 'border-line bg-surface-3 text-ink-muted',
      )}
      aria-hidden
    >
      <Icon className={size === 'md' ? 'size-[18px]' : 'size-4'} />
    </div>
  );
}
