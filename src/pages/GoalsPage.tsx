import { useMemo, useState } from 'react';
import { CalendarDays, Pencil, PiggyBank, Plus, Target, Trash2, Trophy } from 'lucide-react';
import type { Goal } from '@/domain/types';
import { useFinance } from '@/hooks/useFinance';
import { useToast } from '@/hooks/useToast';
import { useToday } from '@/hooks/useToday';
import { goalPlan, goalProgress, sumAmounts } from '@/lib/finance';
import { formatBRL, formatDate, formatPercent } from '@/utils/format';
import { Button, IconButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Badge, EmptyState, PageHeader, ProgressBar } from '@/components/ui/Feedback';
import { GoalFormModal } from '@/components/goals/GoalFormModal';
import { ContributionModal } from '@/components/goals/ContributionModal';

function motivation(progress: number, status: ReturnType<typeof goalPlan>['status']): string {
  if (status === 'done') return 'Meta conquistada! Hora de comemorar e definir o próximo objetivo. 🏆';
  if (status === 'overdue') return 'O prazo passou, mas o progresso continua valendo. Que tal definir uma nova data?';
  if (progress >= 75) return 'Reta final! Falta pouco para chegar lá. 🚀';
  if (progress >= 50) return 'Mais da metade do caminho. Continue no ritmo! 💪';
  if (progress >= 25) return 'Bom começo! A constância é o que faz a diferença.';
  if (progress > 0) return 'Todo grande objetivo começa com o primeiro passo. 🌱';
  return 'Que tal fazer o primeiro aporte hoje?';
}

export default function GoalsPage() {
  const { goals, deleteGoal } = useFinance();
  const toast = useToast();
  const today = useToday();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [deleting, setDeleting] = useState<Goal | null>(null);
  const [contributing, setContributing] = useState<Goal | null>(null);

  const stats = useMemo(() => {
    const target = sumAmounts(goals.map((g) => g.targetAmount));
    const saved = sumAmounts(goals.map((g) => Math.min(g.currentAmount, g.targetAmount)));
    const monthly = sumAmounts(goals.map((g) => goalPlan(g, today).monthlyNeeded ?? 0));
    return { target, saved, monthly, done: goals.filter((g) => goalProgress(g) >= 100).length };
  }, [goals, today]);

  const sorted = useMemo(() => [...goals].sort((a, b) => goalProgress(a) - goalProgress(b) || a.name.localeCompare(b.name)), [goals]);

  const openNew = () => { setEditing(null); setFormOpen(true); };

  return (
    <>
      <PageHeader
        title="Metas financeiras"
        description="Transforme sonhos em planos com valores e prazos claros."
        actions={<Button icon={Plus} onClick={openNew}>Nova meta</Button>}
      />

      {goals.length > 0 && (
        <div className="mb-4 grid gap-4 sm:grid-cols-3">
          <Card className="p-5">
            <p className="text-xs text-ink-muted">Total acumulado</p>
            <p className="num mt-2 text-2xl font-semibold text-ink">{formatBRL(stats.saved)}</p>
            <p className="mt-1 text-xs text-ink-subtle">de {formatBRL(stats.target)} ({formatPercent(stats.target ? (stats.saved / stats.target) * 100 : 0)})</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs text-ink-muted">Para cumprir os prazos</p>
            <p className="num mt-2 text-2xl font-semibold text-ink">{formatBRL(stats.monthly)}<span className="text-sm font-normal text-ink-subtle">/mês</span></p>
            <p className="mt-1 text-xs text-ink-subtle">Soma do aporte mensal necessário</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs text-ink-muted">Metas concluídas</p>
            <p className="num mt-2 text-2xl font-semibold text-ink">{stats.done} <span className="text-sm font-normal text-ink-subtle">de {goals.length}</span></p>
            <p className="mt-1 text-xs text-ink-subtle">Cada conquista conta!</p>
          </Card>
        </div>
      )}

      {goals.length === 0 ? (
        <Card>
          <EmptyState
            icon={Target}
            title="Nenhuma meta criada"
            description="Comece por uma reserva de emergência ou por aquele sonho que você vem adiando."
            action={<Button icon={Plus} onClick={openNew}>Criar primeira meta</Button>}
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {sorted.map((g) => {
            const progress = goalProgress(g);
            const plan = goalPlan(g, today);
            const done = plan.status === 'done';
            return (
              <Card key={g.id} className="flex flex-col p-5 transition hover:border-line-strong">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className={done ? 'grid size-10 shrink-0 place-items-center rounded-xl bg-income/12 text-income-text' : 'grid size-10 shrink-0 place-items-center rounded-xl bg-accent/12 text-accent'}>
                      {done ? <Trophy className="size-5" aria-hidden /> : <Target className="size-5" aria-hidden />}
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate text-sm font-semibold text-ink">{g.name}</h2>
                      <div className="mt-0.5 flex flex-wrap gap-1.5">
                        {g.isDemo && <Badge>demo</Badge>}
                        {plan.status === 'overdue' && <Badge tone="warning">Prazo vencido</Badge>}
                        {done && <Badge tone="income">Concluída</Badge>}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0">
                    <IconButton icon={Pencil} label={`Editar meta ${g.name}`} onClick={() => { setEditing(g); setFormOpen(true); }} />
                    <IconButton icon={Trash2} tone="danger" label={`Excluir meta ${g.name}`} onClick={() => setDeleting(g)} />
                  </div>
                </div>
                {g.description && <p className="mt-3 line-clamp-2 text-sm text-ink-muted">{g.description}</p>}

                <div className="mt-5 flex items-end justify-between">
                  <div>
                    <p className="num text-xl font-semibold text-ink">{formatBRL(g.currentAmount)}</p>
                    <p className="num text-xs text-ink-subtle">de {formatBRL(g.targetAmount)}</p>
                  </div>
                  <p className="num text-2xl font-semibold text-accent">{formatPercent(Math.floor(progress * 10) / 10)}</p>
                </div>
                <ProgressBar value={progress} tone={done ? 'income' : 'accent'} label={`Progresso da meta ${g.name}`} className="mt-3" />

                <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg bg-surface-2/60 p-2.5">
                    <dt className="flex items-center gap-1 text-ink-subtle"><CalendarDays className="size-3" aria-hidden /> Prazo</dt>
                    <dd className="mt-1 font-medium text-ink">{g.deadline ? formatDate(g.deadline) : 'Sem prazo'}</dd>
                  </div>
                  <div className="rounded-lg bg-surface-2/60 p-2.5">
                    <dt className="flex items-center gap-1 text-ink-subtle"><PiggyBank className="size-3" aria-hidden /> Guardar por mês</dt>
                    <dd className="num mt-1 font-medium text-ink">
                      {plan.monthlyNeeded !== null && !done ? formatBRL(plan.monthlyNeeded) : done ? '—' : 'Defina um prazo'}
                    </dd>
                  </div>
                </dl>

                <p className="mt-4 flex-1 text-xs leading-relaxed text-ink-muted">{motivation(progress, plan.status)}</p>
                <Button variant="secondary" size="sm" className="mt-4 w-full" icon={PiggyBank} onClick={() => setContributing(g)}>
                  Guardar / retirar valor
                </Button>
              </Card>
            );
          })}
        </div>
      )}

      <GoalFormModal open={formOpen} goal={editing} onClose={() => setFormOpen(false)} />
      <ContributionModal goal={contributing} onClose={() => setContributing(null)} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Excluir meta?"
        message={deleting ? `A meta "${deleting.name}" e seu histórico de progresso serão removidos.` : ''}
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await deleteGoal(deleting.id);
            toast.success('Meta excluída.');
          } catch {
            toast.error('Não foi possível excluir a meta.');
          }
        }}
      />
    </>
  );
}
