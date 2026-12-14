import { useState } from 'react';
import { Check, Crown, RefreshCw } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge, PageHeader } from '@/components/ui/Feedback';
import { useBillingStatus } from '@/hooks/useBillingStatus';
import { useToast } from '@/hooks/useToast';
import { billingService } from '@/services/billingService';

const FREE_FEATURES = ['4 consultas mensais à IA conectada', 'Dashboard, transações, metas e relatórios', 'Seus dados vinculados à sua conta'];
const PRO_FEATURES = ['20 consultas mensais à IA conectada', 'Todos os recursos incluídos no Free', '5 vezes mais consultas de IA por mês'];

function FeatureList({ features }: { features: string[] }) {
  return (
    <ul className="mt-5 space-y-3">
      {features.map((feature) => (
        <li key={feature} className="flex items-start gap-2.5 text-sm text-ink-muted">
          <Check className="mt-0.5 size-4 shrink-0 text-income-text" aria-hidden />
          <span>{feature}</span>
        </li>
      ))}
    </ul>
  );
}

export default function PlansPage() {
  const { billing, error, loading, refresh } = useBillingStatus();
  const toast = useToast();
  const [checkoutLoading, setCheckoutLoading] = useState(false);

  const isPro = billing?.plan === 'pro';
  const isFree = billing?.plan === 'free';
  const pending = billing?.subscription?.status === 'pending';
  const awaitingFirstPayment = billing?.subscription?.status === 'authorized' && isFree;
  const price = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format((billing?.monthlyPriceCents ?? 2500) / 100);

  const startCheckout = async () => {
    if (!billing?.configured || loading || isPro || awaitingFirstPayment) return;
    setCheckoutLoading(true);
    try {
      const checkoutUrl =
        pending && billing.subscription?.checkoutUrl
          ? billing.subscription.checkoutUrl
          : await billingService.checkout();
      window.location.assign(checkoutUrl);
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Não foi possível iniciar o pagamento.');
      setCheckoutLoading(false);
    }
  };

  return (
    <>
      <PageHeader title="Planos" description="Escolha o nível de apoio ideal para sua rotina financeira." />

      <Card className="mb-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-ink-subtle">Seu plano atual</p>
          <p className="mt-1 text-sm font-semibold text-ink">
            {loading ? 'Consultando assinatura...' : isPro ? 'Pro' : isFree ? 'Free' : 'Indisponível'}
          </p>
          {error && <p className="mt-1 text-xs text-expense-text">{error}</p>}
        </div>
        <Button variant="secondary" size="sm" icon={RefreshCw} loading={loading} onClick={() => void refresh()}>
          Atualizar plano
        </Button>
      </Card>

      {awaitingFirstPayment && (
        <div className="mb-5 rounded-xl border border-warning/25 bg-warning/5 px-4 py-3 text-sm text-warning" role="status">
          Sua assinatura foi autorizada e está aguardando a confirmação do primeiro pagamento pelo Mercado Pago.
        </div>
      )}
      {!billing?.configured && !loading && !error && (
        <div className="mb-5 rounded-xl border border-warning/25 bg-warning/5 px-4 py-3 text-sm text-warning" role="status">
          A assinatura Pro está temporariamente indisponível. Você pode continuar usando os recursos do plano Free.
        </div>
      )}

      <section className="grid gap-4 lg:grid-cols-2" aria-label="Comparação de planos">
        <Card className={`flex flex-col p-5 sm:p-6 ${isFree ? 'border-line-strong' : ''}`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-subtle">Essencial</p>
              <h2 className="mt-1 text-xl font-semibold text-ink">Free</h2>
            </div>
            {isFree && <Badge tone="neutral">Plano atual</Badge>}
          </div>
          <p className="mt-4 text-3xl font-semibold tracking-tight text-ink">Grátis</p>
          <p className="mt-1 text-sm text-ink-muted">Para organizar suas finanças sem mensalidade.</p>
          <FeatureList features={FREE_FEATURES} />
          <div className="mt-6 rounded-xl border border-line bg-surface-2/50 px-3 py-2.5 text-center text-xs font-medium text-ink-muted">
            {isFree ? 'Você está neste plano' : 'Disponível para começar sem mensalidade'}
          </div>
        </Card>

        <Card className={`relative flex flex-col overflow-hidden p-5 sm:p-6 ${isPro ? 'border-accent/50 ring-1 ring-accent/20' : 'border-accent/30'}`}>
          <div className="pointer-events-none absolute -right-16 -top-20 size-48 rounded-full bg-accent/15 blur-3xl" aria-hidden />
          <div className="relative flex items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-accent">
                <Crown className="size-3.5" aria-hidden />
                Mais inteligência
              </p>
              <h2 className="mt-1 text-xl font-semibold text-ink">Pro</h2>
            </div>
            {isPro && <Badge tone="accent">Plano atual</Badge>}
          </div>
          <p className="relative mt-4 text-3xl font-semibold tracking-tight text-ink">
            {price}<span className="ml-1 text-sm font-normal text-ink-muted">/ mês</span>
          </p>
          <p className="relative mt-1 text-sm text-ink-muted">Cobrança recorrente no cartão de crédito pelo Mercado Pago. Cancele quando quiser.</p>
          <div className="relative">
            <FeatureList features={PRO_FEATURES} />
          </div>
          {isPro ? (
            <ButtonLink className="mt-6 w-full" variant="secondary" to="/configuracoes">
              Gerenciar assinatura
            </ButtonLink>
          ) : (
            <Button
              className="relative mt-6 w-full"
              loading={checkoutLoading}
              disabled={loading || !billing?.configured || awaitingFirstPayment}
              onClick={() => void startCheckout()}
            >
              {loading
                ? 'Consultando plano...'
                : awaitingFirstPayment
                  ? 'Aguardando confirmação'
                  : !billing?.configured
                    ? 'Indisponível no momento'
                    : pending
                      ? 'Continuar pagamento'
                      : `Assinar Pro por ${price}/mês`}
            </Button>
          )}
          {pending && !isPro && (
            <p className="relative mt-2 text-center text-xs text-warning">Há um pagamento pendente. Continue para concluir sua assinatura.</p>
          )}
          {!billing?.configured && !loading && !error && (
            <p className="relative mt-2 text-center text-xs text-ink-subtle">Fale com o suporte se precisar de ajuda.</p>
          )}
        </Card>
      </section>

      <p className="mt-5 text-center text-xs leading-5 text-ink-subtle">
        A assinatura Pro é ativada após a confirmação do pagamento. Os recursos de gestão financeira permanecem disponíveis no Free.
      </p>
    </>
  );
}
