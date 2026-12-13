import { type FormEvent, useState } from 'react';
import { Database, FlaskConical, Sparkles, Trash2, UserRound } from 'lucide-react';
import { useFinance } from '@/hooks/useFinance';
import { useToast } from '@/hooks/useToast';
import { createAssistantProvider } from '@/services/assistant/providers';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field, Input } from '@/components/ui/Field';
import { Badge, PageHeader } from '@/components/ui/Feedback';

type Pending = 'load-demo' | 'clear-demo' | 'clear-all' | null;

export default function SettingsPage() {
  const { profile, saveProfile, transactions, goals, cards, hasDemoData, loadDemoData, clearDemoData, clearAllData } = useFinance();
  const toast = useToast();
  const [name, setName] = useState(profile.name);
  const [pending, setPending] = useState<Pending>(null);
  const provider = createAssistantProvider();

  const demoCount = transactions.filter((t) => t.isDemo).length + goals.filter((g) => g.isDemo).length + cards.filter((c) => c.isDemo).length;
  const userCount = transactions.length + goals.length + cards.length - demoCount;

  const onSaveProfile = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim().slice(0, 40);
    try {
      saveProfile({ name: trimmed });
      setName(trimmed);
      toast.success('Perfil atualizado.');
    } catch {
      toast.error('Não foi possível salvar o perfil.');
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
      message: 'Todas as transações, metas, cartões e o histórico do chat serão apagados deste navegador. Essa ação não pode ser desfeita.',
      label: 'Apagar tudo',
      tone: 'danger' as const,
      run: async () => {
        await clearAllData();
        toast.success('Todos os dados foram apagados.');
      },
    },
  };
  const dialog = pending ? dialogs[pending] : null;

  return (
    <>
      <PageHeader title="Configurações" description="Personalize o app e gerencie seus dados." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <CardHeader title="Perfil" description="Usado na saudação do dashboard e do assistente." />
          <form onSubmit={onSaveProfile} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <Field label="Como podemos te chamar?" className="flex-1">
              {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Seu nome" autoComplete="given-name" />}
            </Field>
            <Button type="submit" icon={UserRound} disabled={name.trim() === profile.name}>
              Salvar
            </Button>
          </form>
        </Card>

        <Card className="p-5">
          <CardHeader title="Assistente" description="Como as respostas são geradas." />
          <div className="mt-4 flex gap-3 rounded-xl border border-line bg-surface-2/50 p-4">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
            <div className="text-sm">
              <p className="flex items-center gap-2 font-medium text-ink">
                {provider.label}
                <Badge tone={provider.mode === 'local' ? 'warning' : 'income'}>{provider.mode === 'local' ? 'sem API' : 'API configurada'}</Badge>
              </p>
              <p className="mt-1 text-ink-muted">
                {provider.mode === 'local'
                  ? 'O assistente interpreta perguntas em português com regras próprias e calcula as respostas sobre os seus dados. Nenhum dado sai do navegador. A integração com um LLM (ex.: Claude API) pode ser ativada via backend. Veja o README.'
                  : 'As perguntas são enviadas ao backend configurado em VITE_ASSISTANT_API_URL, junto com um resumo agregado dos seus dados.'}
              </p>
            </div>
          </div>
        </Card>

        <Card className="p-5 lg:col-span-2">
          <CardHeader title="Dados" description="Tudo fica salvo no armazenamento local deste navegador (LocalStorage)." />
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
            O FinanSmart AI não se conecta a bancos e não armazena números de cartão, senhas ou dados bancários. Limpar os dados do navegador apaga as informações do app.
          </p>
        </Card>
      </div>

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
