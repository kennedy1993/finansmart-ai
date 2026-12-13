import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/utils/cn';

interface Props {
  label: string;
  value: string;
  icon: LucideIcon;
  tone?: 'accent' | 'income' | 'expense' | 'neutral';
  footer?: ReactNode;
  highlight?: boolean;
}

const ICON_TONES = {
  accent: 'bg-accent/12 text-accent',
  income: 'bg-income/12 text-income-text',
  expense: 'bg-expense/12 text-expense-text',
  neutral: 'bg-surface-3 text-ink-muted',
};

export function StatCard({ label, value, icon: Icon, tone = 'neutral', footer, highlight }: Props) {
  return (
    <div
      className={cn(
        'card relative overflow-hidden p-5 transition duration-200 hover:-translate-y-0.5 hover:border-line-strong',
        highlight && 'border-accent/30 bg-gradient-to-br from-accent/[0.14] via-surface/80 to-accent-blue/[0.08]',
      )}
    >
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium tracking-wide text-ink-muted">{label}</p>
        <span className={cn('grid size-8 place-items-center rounded-lg', ICON_TONES[tone])}>
          <Icon className="size-4" aria-hidden />
        </span>
      </div>
      <p className="num mt-3 text-[26px] leading-none font-semibold tracking-tight text-ink">{value}</p>
      {footer && <div className="mt-3">{footer}</div>}
    </div>
  );
}
