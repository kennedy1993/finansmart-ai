import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowLeftRight, ArrowUpRight, Crown, PiggyBank, Plus, Sparkles, Target, Wallet } from 'lucide-react';
import { useFinance } from '@/hooks/useFinance';
import { useMonthSummary } from '@/hooks/useMonthSummary';
import { buildInsights } from '@/lib/insights';
import { goalPlan, goalProgress, monthlySeries } from '@/lib/finance';
import { dashboardBrief } from '@/services/assistant/engine';
import { monthLabel } from '@/utils/date';
import { formatBRL, formatDate, formatLongDate, formatPercent } from '@/utils/format';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { Badge, EmptyState, ProgressBar } from '@/components/ui/Feedback';
import { Delta } from '@/components/ui/Delta';
import { StatCard } from '@/components/ui/StatCard';
import { IncomeExpenseChart } from '@/components/charts/IncomeExpenseChart';
import { CategoryBreakdown } from '@/components/charts/CategoryBreakdown';
import { TransactionRow } from '@/components/transactions/TransactionRow';
import { TransactionFormModal } from '@/components/transactions/TransactionFormModal';
import { InsightList } from '@/components/dashboard/InsightList';
import { useBillingStatus } from '@/hooks/useBillingStatus';

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

export default function DashboardPage() {
  const { transactions, goals, cards, profile } = useFinance();
  const { billing, error: billingError, refresh: refreshBilling } = useBillingStatus();
  const summary = useMonthSummary();
  const { today, currentKey, current, change, balance, categories } = summary;
  const [formOpen, setFormOpen] = useState(false);

  const series = useMemo(() => monthlySeries(transactions, currentKey, 6), [transactions, currentKey]);
  const insights = useMemo(() => buildInsights({ transactions, goals, cards, today }), [transactions, goals, cards, today]);
  const brief = useMemo(
    () => dashboardBrief({ transactions, goals, cards, today, userName: profile.name }),
    [transactions, goals, cards, today, profile.name],
  );
  const activeGoals = goals.filter((g) => goalProgress(g) < 100).slice(0, 3);
  const name = profile.name.trim().split(' ')[0];

  return (
    <>
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-ink-subtle first-letter:uppercase">{formatLongDate(today)}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {greeting()}
            {name ? `, ${name}` : ''} 👋
          </h1>
          <p className="mt-1 text-sm text-ink-muted">Este é o retrato da sua vida financeira em {monthLabel(currentKey)}.</p>
        </div>
        <div className="flex gap-2">
          <ButtonLink to="/assistente" variant="secondary" icon={Sparkles}>
            Perguntar à IA
          </ButtonLink>
          <Button icon={Plus} onClick={() => setFormOpen(true)}>
            Nova transação
          </Button>
        </div>
      </div>

      {billing?.plan === 'free' && billing.configured && (
        <Card className="relative mb-5 overflow-hidden border-accent/30 bg-gradient-to-r from-accent/10 via-surface to-accent-blue/10 p-4 sm:p-5">
          <div className="pointer-events-none absolute -right-12 -top-20 size-48 rounded-full bg-accent/15 blur-3xl" aria-hidden />
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-accent to-accent-blue text-white shadow-lg shadow-accent/20">
                <Crown className="size-5" aria-hidden />
              </span>
              <div>
                <Badge tone="accent">Plano Free</Badge>
                <h2 className="mt-2 text-base font-semibold text-ink">Conheça o plano Pro</h2>
                <p className="mt-1 max-w-2xl text-sm leading-6 text-ink-muted">
                  O Free inclui 4 consultas mensais à IA conectada. No Pro, são 20 por R$ 25,00/mês, com cobrança recorrente e cancelamento quando quiser.
                </p>
              </div>
            </div>
            <ButtonLink to="/planos" className="relative sm:shrink-0" icon={Sparkles}>
              Ver planos
            </ButtonLink>
          </div>
        </Card>
      )}
      {billingError && (
        <Card className="mb-5 flex flex-col gap-3 border-warning/25 p-4 sm:flex-row sm:items-center sm:justify-between" role="alert">
          <p className="text-sm text-ink-muted">Não foi possível consultar seu plano: {billingError}</p>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => void refreshBilling()}>
              Tentar novamente
            </Button>
            <ButtonLink to="/planos" size="sm" variant="secondary">
              Ver planos
            </ButtonLink>
          </div>
        </Card>
      )}

      <section aria-label="Indicadores do mês" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          highlight
          label="Saldo disponível"
          value={formatBRL(balance)}
          icon={Wallet}
          tone="accent"
          footer={<span className="text-xs text-ink-subtle">Receitas − despesas registradas</span>}
        />
        <StatCard
          label="Receitas do mês"
          value={formatBRL(current.income)}
          icon={ArrowUpRight}
          tone="income"
          footer={<Delta value={change.income} />}
        />
        <StatCard
          label="Despesas do mês"
          value={formatBRL(current.expense)}
          icon={ArrowDownRight}
          tone="expense"
          footer={<Delta value={change.expense} positiveIsGood={false} />}
        />
        <StatCard
          label="Economia do mês"
          value={formatBRL(current.savings)}
          icon={PiggyBank}
          tone={current.savings >= 0 ? 'income' : 'expense'}
          footer={
            <span className="text-xs text-ink-subtle">
              Taxa de economia:{' '}
              <span className="num font-medium text-ink">{current.savingsRate === null ? '—' : formatPercent(current.savingsRate)}</span>
            </span>
          }
        />
      </section>

      <section className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <CardHeader title="Receitas vs. despesas" description="Últimos 6 meses" />
          <div className="mt-4">
            {transactions.length === 0 ? (
              <EmptyState icon={ArrowLeftRight} title="Sem dados para o gráfico" description="Registre transações para acompanhar sua evolução." />
            ) : (
              <IncomeExpenseChart data={series} />
            )}
          </div>
        </Card>
        <Card className="p-5">
          <CardHeader title="Despesas por categoria" description={monthLabel(currentKey)} />
          <div className="mt-5">
            {categories.length === 0 ? (
              <EmptyState icon={PiggyBank} title="Nenhuma despesa no mês" className="py-8" />
            ) : (
              <CategoryBreakdown items={categories} limit={5} />
            )}
          </div>
        </Card>
      </section>

      <section className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <CardHeader
            title="Últimas transações"
            action={
              <Link to="/transacoes" className="text-xs font-medium text-accent hover:underline">
                Ver todas
              </Link>
            }
          />
          {transactions.length === 0 ? (
            <EmptyState
              icon={ArrowLeftRight}
              title="Nenhuma transação ainda"
              description="Comece registrando sua primeira receita ou despesa."
              action={<Button icon={Plus} onClick={() => setFormOpen(true)}>Adicionar transação</Button>}
            />
          ) : (
            <ul className="mt-3 -mx-2">
              {transactions.slice(0, 6).map((t) => (
                <TransactionRow key={t.id} transaction={t} />
              ))}
            </ul>
          )}
        </Card>

        <div className="grid content-start gap-4">
          <Card className="relative overflow-hidden border-accent/25 p-5">
            <div className="pointer-events-none absolute -top-16 -right-16 size-48 rounded-full bg-accent/20 blur-3xl" aria-hidden />
            <div className="relative">
              <div className="flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-accent to-accent-blue text-white">
                  <Sparkles className="size-4" aria-hidden />
                </span>
                <div>
                  <p className="text-sm font-semibold text-ink">FinanSmart Assistant</p>
                  <p className="text-[11px] text-ink-subtle">Resumo com base nos seus dados</p>
                </div>
              </div>
              <ul className="mt-4 space-y-2 text-sm text-ink-muted">
                {brief.map((line) => (
                  <li key={line} className="flex gap-2">
                    <span className="mt-2 size-1 shrink-0 rounded-full bg-accent" aria-hidden />
                    {line}
                  </li>
                ))}
              </ul>
              <Link
                to="/assistente"
                className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-accent transition hover:gap-2"
              >
                Conversar com o assistente →
              </Link>
            </div>
          </Card>

          <Card className="p-5">
            <CardHeader title="Alertas inteligentes" />
            <div className="mt-4">
              {insights.length === 0 ? (
                <p className="text-sm text-ink-muted">Nenhum alerta no momento. Tudo sob controle! ✨</p>
              ) : (
                <InsightList insights={insights} limit={3} />
              )}
            </div>
          </Card>
        </div>
      </section>

      <section className="mt-4">
        <Card className="p-5">
          <CardHeader
            title="Metas em andamento"
            action={
              <Link to="/metas" className="text-xs font-medium text-accent hover:underline">
                Gerenciar metas
              </Link>
            }
          />
          {activeGoals.length === 0 ? (
            <EmptyState
              icon={Target}
              title="Nenhuma meta em andamento"
              description="Defina um objetivo, como uma reserva de emergência, e acompanhe o progresso."
              action={
                <ButtonLink to="/metas" variant="secondary">
                  Criar meta
                </ButtonLink>
              }
              className="py-8"
            />
          ) : (
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {activeGoals.map((g) => {
                const p = goalProgress(g);
                const plan = goalPlan(g, today);
                return (
                  <div key={g.id} className="rounded-xl border border-line bg-surface-2/50 p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-sm font-medium text-ink">{g.name}</p>
                      <p className="num text-sm font-semibold text-accent">{formatPercent(p)}</p>
                    </div>
                    <ProgressBar value={p} label={`Progresso da meta ${g.name}`} className="mt-3" />
                    <p className="num mt-2.5 text-xs text-ink-subtle">
                      {formatBRL(g.currentAmount)} de {formatBRL(g.targetAmount)}
                      {g.deadline && plan.status !== 'overdue' && ` · até ${formatDate(g.deadline)}`}
                      {plan.status === 'overdue' && ' · prazo vencido'}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </section>

      <TransactionFormModal open={formOpen} onClose={() => setFormOpen(false)} />
    </>
  );
}
