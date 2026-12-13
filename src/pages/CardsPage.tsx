import { useMemo, useState } from 'react';
import { CalendarClock, CreditCard as CardIcon, Pencil, Plus, Trash2 } from 'lucide-react';
import type { CreditCard } from '@/domain/types';
import { useFinance } from '@/hooks/useFinance';
import { useToast } from '@/hooks/useToast';
import { availableLimit, limitUsage, sumAmounts } from '@/lib/finance';
import { formatBRL, formatPercent } from '@/utils/format';
import { Button, IconButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Badge, EmptyState, PageHeader, ProgressBar } from '@/components/ui/Feedback';
import { CardFormModal } from '@/components/cards/CardFormModal';
import { CreditCardVisual } from '@/components/cards/CreditCardVisual';

function usageTone(usage: number) {
  if (usage >= 90) return 'expense' as const;
  if (usage >= 70) return 'warning' as const;
  return 'accent' as const;
}

export default function CardsPage() {
  const { cards, deleteCard } = useFinance();
  const toast = useToast();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CreditCard | null>(null);
  const [deleting, setDeleting] = useState<CreditCard | null>(null);

  const totals = useMemo(() => {
    const limit = sumAmounts(cards.map((c) => c.limit));
    const used = sumAmounts(cards.map((c) => c.usedLimit));
    return { limit, used, available: sumAmounts(cards.map(availableLimit)), usage: limit ? (used / limit) * 100 : 0 };
  }, [cards]);

  const openNew = () => { setEditing(null); setFormOpen(true); };

  return (
    <>
      <PageHeader
        title="Cartões de crédito"
        description="Acompanhe limites, fechamento e vencimento das faturas."
        actions={<Button icon={Plus} onClick={openNew}>Novo cartão</Button>}
      />

      {cards.length > 0 && (
        <Card className="mb-4 p-5">
          <div className="grid gap-5 sm:grid-cols-3">
            <div>
              <p className="text-xs text-ink-muted">Limite total</p>
              <p className="num mt-1.5 text-xl font-semibold text-ink">{formatBRL(totals.limit)}</p>
            </div>
            <div>
              <p className="text-xs text-ink-muted">Utilizado</p>
              <p className="num mt-1.5 text-xl font-semibold text-expense-text">{formatBRL(totals.used)}</p>
            </div>
            <div>
              <p className="text-xs text-ink-muted">Disponível</p>
              <p className="num mt-1.5 text-xl font-semibold text-income-text">{formatBRL(totals.available)}</p>
            </div>
          </div>
          <ProgressBar value={totals.usage} tone={usageTone(totals.usage)} label="Uso total dos limites" className="mt-5" />
          <p className="mt-2 text-xs text-ink-subtle">{formatPercent(totals.usage)} do limite total comprometido</p>
        </Card>
      )}

      {cards.length === 0 ? (
        <Card>
          <EmptyState
            icon={CardIcon}
            title="Nenhum cartão cadastrado"
            description="Cadastre seus cartões para acompanhar o limite disponível e as datas da fatura. Não pedimos números nem dados sensíveis."
            action={<Button icon={Plus} onClick={openNew}>Adicionar cartão</Button>}
          />
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {cards.map((c) => {
            const usage = limitUsage(c);
            return (
              <Card key={c.id} className="p-4">
                <CreditCardVisual card={c} />
                <div className="mt-4 flex items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2">
                    {c.isDemo && <Badge>demo</Badge>}
                    {usage >= 80 && <Badge tone="warning">Limite alto</Badge>}
                  </div>
                  <div className="flex">
                    <IconButton icon={Pencil} label={`Editar ${c.name}`} onClick={() => { setEditing(c); setFormOpen(true); }} />
                    <IconButton icon={Trash2} tone="danger" label={`Excluir ${c.name}`} onClick={() => setDeleting(c)} />
                  </div>
                </div>
                <div className="px-1">
                  <div className="mt-2 flex justify-between text-xs">
                    <span className="text-ink-muted">Utilizado</span>
                    <span className="num text-ink">{formatBRL(c.usedLimit)} de {formatBRL(c.limit)}</span>
                  </div>
                  <ProgressBar value={usage} tone={usageTone(usage)} label={`Uso do limite do ${c.name}`} className="mt-2" />
                  <p className="mt-1.5 text-right text-xs text-ink-subtle">{formatPercent(usage)} usado</p>
                  <div className="mt-3 flex gap-2 text-xs">
                    <div className="flex flex-1 items-center gap-2 rounded-lg bg-surface-2/60 p-2.5">
                      <CalendarClock className="size-3.5 text-ink-subtle" aria-hidden />
                      <span className="text-ink-muted">Fecha dia <strong className="text-ink">{c.closingDay}</strong></span>
                    </div>
                    <div className="flex flex-1 items-center gap-2 rounded-lg bg-surface-2/60 p-2.5">
                      <CalendarClock className="size-3.5 text-ink-subtle" aria-hidden />
                      <span className="text-ink-muted">Vence dia <strong className="text-ink">{c.dueDay}</strong></span>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <CardFormModal open={formOpen} card={editing} onClose={() => setFormOpen(false)} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Excluir cartão?"
        message={deleting ? `O cartão "${deleting.name}" será removido do FinanSmart.` : ''}
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await deleteCard(deleting.id);
            toast.success('Cartão excluído.');
          } catch {
            toast.error('Não foi possível excluir o cartão.');
          }
        }}
      />
    </>
  );
}
