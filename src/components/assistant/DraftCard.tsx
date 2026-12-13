import { Check, CircleCheck, Pencil, X } from 'lucide-react';
import { CATEGORIES, PAYMENT_METHODS } from '@/domain/categories';
import type { TransactionInput } from '@/domain/types';
import { formatBRL, formatDate } from '@/utils/format';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/cn';

export type DraftStatus = 'pending' | 'saved' | 'cancelled';

interface Props {
  draft: TransactionInput;
  status: DraftStatus;
  busy?: boolean;
  onConfirm: () => void;
  onEdit: () => void;
  onCancel: () => void;
}

/** Cartão de confirmação: nada é salvo sem o usuário aprovar. */
export function DraftCard({ draft, status, busy, onConfirm, onEdit, onCancel }: Props) {
  const isIncome = draft.type === 'income';
  const rows: Array<[string, string]> = [
    ['Descrição', draft.description],
    ['Categoria', CATEGORIES[draft.category].label],
    ['Data', formatDate(draft.date)],
    ['Pagamento', PAYMENT_METHODS[draft.paymentMethod]],
  ];
  return (
    <div className={cn('mt-3 rounded-xl border bg-surface/80 p-3.5', status === 'pending' ? 'border-accent/30' : 'border-line opacity-80')}>
      <div className="flex items-center justify-between">
        <span className={cn('text-[11px] font-medium tracking-wide uppercase', isIncome ? 'text-income-text' : 'text-expense-text')}>
          {isIncome ? 'Receita' : 'Despesa'}
        </span>
        <span className={cn('num text-lg font-semibold', isIncome ? 'text-income-text' : 'text-ink')}>{formatBRL(draft.amount)}</span>
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="text-ink-subtle">{k}</dt>
            <dd className="truncate text-ink">{v}</dd>
          </div>
        ))}
      </dl>
      {status === 'pending' ? (
        <div className="mt-3.5 flex flex-wrap gap-2">
          <Button size="sm" icon={Check} onClick={onConfirm} loading={busy}>
            Confirmar
          </Button>
          <Button size="sm" variant="secondary" icon={Pencil} onClick={onEdit} disabled={busy}>
            Editar
          </Button>
          <Button size="sm" variant="ghost" icon={X} onClick={onCancel} disabled={busy}>
            Cancelar
          </Button>
        </div>
      ) : (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-muted">
          {status === 'saved' ? (
            <>
              <CircleCheck className="size-3.5 text-income-text" aria-hidden /> Registrada
            </>
          ) : (
            <>
              <X className="size-3.5" aria-hidden /> Cancelada
            </>
          )}
        </p>
      )}
    </div>
  );
}
