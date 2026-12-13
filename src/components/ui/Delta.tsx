import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { formatPercent } from '@/utils/format';
import { cn } from '@/utils/cn';

/**
 * Variação percentual com ícone + texto (nunca só cor).
 * `positiveIsGood=false` para despesas: subir é ruim.
 */
export function Delta({ value, positiveIsGood = true, suffix = 'vs mês anterior' }: { value: number | null; positiveIsGood?: boolean; suffix?: string }) {
  if (value === null) return <span className="text-xs text-ink-subtle">Sem base de comparação</span>;
  const rounded = Math.round(value * 10) / 10;
  const Icon = rounded > 0 ? ArrowUpRight : rounded < 0 ? ArrowDownRight : Minus;
  const good = rounded === 0 ? null : (rounded > 0) === positiveIsGood;
  return (
    <span className="inline-flex items-center gap-1 text-xs">
      <span
        className={cn(
          'inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-medium',
          good === null ? 'bg-surface-3 text-ink-muted' : good ? 'bg-income/12 text-income-text' : 'bg-expense/12 text-expense-text',
        )}
      >
        <Icon className="size-3" aria-hidden />
        {rounded > 0 ? '+' : ''}
        {formatPercent(rounded)}
      </span>
      <span className="text-ink-subtle">{suffix}</span>
    </span>
  );
}
