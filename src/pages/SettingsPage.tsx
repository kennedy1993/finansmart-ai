import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CreditCard, Database, ExternalLink, FlaskConical, LogOut, RefreshCw, ShieldCheck, Sparkles, Trash2, UserRound, UserX } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useFinance } from '@/hooks/useFinance';
import { useToast } from '@/hooks/useToast';
import { createAssistantProvider } from '@/services/assistant/providers';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field, Input } from '@/components/ui/Field';
import { Badge, PageHeader } from '@/components/ui/Feedback';
import { DeleteAccountDialog } from '@/components/settings/DeleteAccountDialog';
import { billingService, type BillingStatus } from '@/services/billingService';

type Pending = 'load-demo' | 'clear-demo' | 'clear-all' | null;

export default function SettingsPage() {
  const { profile, saveProfile, transactions, goals, cards, hasDemoData, loadDemoData, clearDemoData, clearAllData } = useFinance();
  const { user, logout } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(profile.name);
  const [savingName, setSavingName] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [cancelSubscriptionOpen, setCancelSubscriptionOpen] = useState(false);
  const [billing, setBilling] = useState<BillingStatus | null>(null);
  const [billingError, setBillingError] = useState('');
  const [loadingBilling, setLoadingBilling] = useState(true);
  const [billingAction, setBillingAction] = useState(false);
  const [pending, setPending] = useState<Pending>(null);
  const provider = createAssistantProvider();

  const loadBilling = useCallback(async () => {
    setLoadingBilling(true);
    try {
      setBilling(await billingService.status());
      setBillingError('');
    } catch (error) {
      setBillingError(error instanceof Error ? error.message : 'Não foi possível consultar a assinatura.');
    } finally {
      setLoadingBilling(false);
    }
  }, []);

  useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  const demoCount = transactions.filter((t) => t.isDemo).length + goals.filter((g) => g.isDemo).length + cards.filter((c) => c.isDemo).length;
  const userCount = transactions.length + goals.length + cards.length - demoCount;

  const onSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim().slice(0, 60);
    if (trimmed.length < 2) {
      toast.error('Informe seu nome (mín. 2 caracteres).');
      return;
    }
    setSavingName(true);
    try {
      await saveProfile({ name: trimmed });
      setName(trimmed);
      toast.success('Perfil atualizado.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar o perfil.');
    } finally {
      setSavingName(false);
    }
  };

  const dialogs = {
    'load-demo': {
      title: 'Carregar dados de demonstração?',
      message: 'Vamos adicionar transações, metas e cartões fictícios (marcados como demonstração). Seus próprios registros não serão alterados.',
      label: 'Carregar demonstração',
      tone: 'default' as const,
      run: async () => {
        await loadDemoData();
        toast.success('Dados de demonstração carregados.');
      },
    },
    'clear-demo': {
      title: 'Limpar dados de demonstração?',
      message: 'Somente os registros fictícios serão removidos. O que você cadastrou continua salvo.',
      label: 'Limpar demonstração',
      tone: 'danger' as const,
      run: async () => {
        const n = await clearDemoData();
        toast.success(`${n} registros de demonstração removidos.`);
      },
    },
    'clear-all': {
      title: 'Apagar todos os dados?',
      message: 'Todas as transações, metas, cartões e o histórico do chat da sua conta serão apagados. Sua conta continua ativa. Essa ação não pode ser desfeita.',
      label: 'Apagar tudo',
      tone: 'danger' as const,
      run: async () => {
        await clearAllData();
        toast.success('Todos os dados foram apagados.');
      },
    },
  };
  const dialog = pending ? dialogs[pending] : null;
  const price = billing ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(billing.monthlyPriceCents / 100) : 'R$ 25,00';
  const subscription = billing?.subscription;
  const periodEnd = subscription?.currentPeriodEnd
    ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' }).format(new Date(subscription.currentPeriodEnd))
    : null;

  const onStartCheckout = async () => {
    setBillingAction(true);
    try {
      const checkoutUrl =
        subscription?.status === 'pending' && subscription.checkoutUrl
          ? subscription.checkoutUrl
          : await billingService.checkout();
      window.location.assign(checkoutUrl);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível iniciar o pagamento.');
      setBillingAction(false);
    }
  };

  const onCancelSubscription = async () => {
    setBillingAction(true);
    try {
      await billingService.cancel();
      await loadBilling();
      setCancelSubscriptionOpen(false);
      toast.success('Assinatura cancelada. O acesso Pro permanece até o fim do período pago.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível cancelar a assinatura.');
    } finally {
      setBillingAction(false);
    }
  };

  return (
    <>
      <PageHeader title="Configurações" description="Gerencie sua conta e seus dados." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5 lg:col-span-2">
          <CardHeader
            title="Plano e assinatura"
            description="O plano Free inclui 4 consultas mensais à IA conectada. O Pro inclui 20 consultas por mês."
            action={<CreditCard className="size-4 text-accent" aria-hidden />}
          />
          {billingError ? (
            <div className="mt-4 rounded-xl border border-expense/25 bg-expense/5 p-4 text-sm">
              <p className="text-expense-text">{billingError}</p>
              <Button variant="secondary" size="sm" icon={RefreshCw} className="mt-3" loading={loadingBilling} onClick={() => void loadBilling()}>
                Tentar novamente
              </Button>
            </div>
          ) : (
            <div className="mt-4 flex flex-col gap-4 rounded-xl border border-line bg-surface-2/50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-ink">
                  Plano atual: {loadingBilling ? 'consultando...' : billing?.plan === 'pro' ? 'Pro' : 'Free'}
                </p>
                <p className="mt-1 text-sm text-ink-muted">
                  Pro por {price}/mês, com cobrança recorrente pelo Mercado Pago. Você pode cancelar quando quiser.
                </p>
                {subscription?.status === 'pending' && <p className="mt-2 text-xs text-warning">Pagamento pendente; conclua o checkout para ativar o Pro.</p>}
                {subscription?.status === 'authorized' && (
                  <p className="mt-2 text-xs text-ink-subtle">
                    {billing?.plan === 'pro'
                      ? subscription.nextPaymentAt
                        ? `Próxima cobrança prevista para ${new Intl.DateTimeFormat('pt-BR').format(new Date(subscription.nextPaymentAt))}.`
                        : 'Assinatura ativa.'
                      : 'Assinatura autorizada; aguardando a confirmação do primeiro pagamento.'}
                  </p>
                )}
                {subscription?.status === 'cancelled' && billing?.plan === 'pro' && (
                  <p className="mt-2 text-xs text-ink-subtle">Cancelada; seu acesso Pro continua até {periodEnd ?? 'o fim do período pago'}.</p>
                )}
                {subscription?.status === 'paused' && <p className="mt-2 text-xs text-warning">Assinatura pausada pelo Mercado Pago.</p>}
                {!billing?.configured && (
                  <p className="mt-2 text-xs text-warning">A cobrança ainda não foi configurada pelo administrador.</p>
                )}
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Button variant="secondary" size="sm" icon={RefreshCw} loading={loadingBilling} onClick={() => void loadBilling()}>
                  Atualizar
                </Button>
                {billing?.configured && billing.plan === 'free' && subscription?.status !== 'authorized' && (
                  <Button size="sm" icon={ExternalLink} loading={billingAction} onClick={() => void onStartCheckout()}>
                    {subscription?.status === 'pending' ? 'Continuar pagamento' : `Assinar Pro por ${price}/mês`}
                  </Button>
                )}
                {billing?.configured && (subscription?.status === 'authorized' || subscription?.status === 'pending') && (
                  <Button variant="danger" size="sm" loading={billingAction} onClick={() => setCancelSubscriptionOpen(true)}>
                    Cancelar assinatura
                  </Button>
                )}
              </div>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <CardHeader title="Conta" description="Seu nome aparece na saudação do dashboard e do assistente." />
          <form onSubmit={onSaveProfile} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <Field label="Como podemos te chamar?" className="flex-1">
              {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Seu nome" autoComplete="name" />}
            </Field>
            <Button type="submit" icon={UserRound} loading={savingName} disabled={name.trim() === profile.name}>
              Salvar
            </Button>
          </form>
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-2/50 px-4 py-3">
            <div className="min-w-0">
              <p className="text-xs text-ink-subtle">E-mail de acesso</p>
              <p className="truncate text-sm font-medium text-ink">{user?.email}</p>
            </div>
            <Button variant="secondary" size="sm" icon={LogOut} onClick={() => void logout()}>
              Sair
            </Button>
          </div>
        </Card>

        <Card className="p-5">
          <CardHeader title="Assistente" description="Status do serviço e tratamento dos seus dados." />
          <div className="mt-4 overflow-hidden rounded-xl border border-line bg-surface-2/50">
            <div className="flex items-start gap-3 p-4 sm:p-5">
              <div
                className={`flex size-10 shrink-0 items-center justify-center rounded-xl border ${
                  provider.mode === 'local' ? 'border-warning/20 bg-warning/10 text-warning' : 'border-accent/20 bg-accent/10 text-accent'
                }`}
              >
                <Sparkles className="size-4" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="text-sm font-semibold text-ink">{provider.label}</p>
                  <Badge tone={provider.mode === 'local' ? 'warning' : 'income'} className="gap-1.5">
                    <span className={`size-1.5 rounded-full ${provider.mode === 'local' ? 'bg-warning' : 'bg-income-text'}`} aria-hidden />
                    {provider.mode === 'local' ? 'Modo local' : 'API configurada'}
                  </Badge>
                </div>
                <p className="mt-1.5 text-sm leading-6 text-ink-muted">
                  {provider.mode === 'local'
                    ? 'As respostas são calculadas no próprio app com regras financeiras locais.'
                    : 'O servidor do FinanSmart consulta a Groq para gerar respostas personalizadas sobre suas finanças.'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5 border-t border-line bg-base/20 px-4 py-3.5 sm:px-5">
              <ShieldCheck className={`mt-0.5 size-4 shrink-0 ${provider.mode === 'local' ? 'text-warning' : 'text-income-text'}`} aria-hidden />
              <p className="text-xs leading-5 text-ink-muted">
                <span className="font-semibold text-ink">Privacidade dos dados: </span>
                {provider.mode === 'local'
                  ? 'suas perguntas são processadas no app e não são enviadas a serviços externos de IA.'
                  : 'sua pergunta, até 10 mensagens recentes e um resumo financeiro são enviados à Groq. A lista completa de transações não é enviada.'}
              </p>
            </div>
          </div>
        </Card>

        <Card className="p-5 lg:col-span-2">
          <CardHeader title="Dados" description="Seus registros ficam salvos no servidor, vinculados à sua conta." />
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-line bg-surface-2/50 p-4">
              <Database className="size-4 text-ink-subtle" aria-hidden />
              <p className="num mt-2 text-xl font-semibold text-ink">{userCount}</p>
              <p className="text-xs text-ink-muted">registros seus</p>
            </div>
            <div className="rounded-xl border border-line bg-surface-2/50 p-4">
              <FlaskConical className="size-4 text-warning" aria-hidden />
              <p className="num mt-2 text-xl font-semibold text-ink">{demoCount}</p>
              <p className="text-xs text-ink-muted">registros de demonstração</p>
            </div>
            <div className="flex flex-col justify-center gap-2 rounded-xl border border-line bg-surface-2/50 p-4">
              {hasDemoData ? (
                <Button variant="secondary" size="sm" icon={FlaskConical} onClick={() => setPending('clear-demo')}>
                  Limpar demonstração
                </Button>
              ) : (
                <Button variant="secondary" size="sm" icon={FlaskConical} onClick={() => setPending('load-demo')}>
                  Carregar demonstração
                </Button>
              )}
              <Button variant="ghost" size="sm" icon={Trash2} className="text-expense-text hover:text-expense-text" onClick={() => setPending('clear-all')}>
                Apagar todos os dados
              </Button>
            </div>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-ink-subtle">
            O FinanSmart AI não se conecta a bancos e não armazena números de cartão, CVV ou dados bancários. Sua senha é guardada apenas como hash (scrypt).
          </p>
        </Card>

        <Card className="p-5">
          <CardHeader title="Privacidade e termos" description="Consulte os documentos do serviço." />
          <div className="mt-4 flex flex-wrap gap-4 text-sm">
            <Link to="/privacidade" className="font-medium text-accent hover:underline">Política de Privacidade</Link>
            <Link to="/termos" className="font-medium text-accent hover:underline">Termos de Uso</Link>
          </div>
          <p className="mt-3 text-xs text-warning">Os documentos estão em rascunho e precisam de revisão antes do lançamento público.</p>
        </Card>

        <Card className="border-expense/25 p-5 lg:col-span-2">
          <CardHeader
            title="Excluir conta"
            description="Remove permanentemente sua conta e todos os dados vinculados a ela (transações, metas, cartões e sessões)."
          />
          <div className="mt-4">
            <Button variant="danger" icon={UserX} onClick={() => setDeleteOpen(true)}>
              Excluir minha conta
            </Button>
          </div>
        </Card>
      </div>

      <DeleteAccountDialog open={deleteOpen} onClose={() => setDeleteOpen(false)} />
      <ConfirmDialog
        open={cancelSubscriptionOpen}
        onClose={() => setCancelSubscriptionOpen(false)}
        title="Cancelar assinatura Pro?"
        message="O Mercado Pago não fará as próximas cobranças. Seu acesso Pro continuará até o fim do período já pago."
        confirmLabel="Confirmar cancelamento"
        tone="danger"
        onConfirm={onCancelSubscription}
      />

      <ConfirmDialog
        open={Boolean(dialog)}
        onClose={() => setPending(null)}
        title={dialog?.title ?? ''}
        message={dialog?.message ?? ''}
        confirmLabel={dialog?.label}
        tone={dialog?.tone}
        onConfirm={async () => {
          try {
            await dialog?.run();
          } catch {
            toast.error('Não foi possível concluir a operação.');
          }
        }}
      />
    </>
  );
}
