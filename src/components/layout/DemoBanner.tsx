import { useState } from 'react';
import { FlaskConical } from 'lucide-react';
import { useFinance } from '@/hooks/useFinance';
import { useToast } from '@/hooks/useToast';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

export function DemoBanner() {
  const { hasDemoData, clearDemoData } = useFinance();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  if (!hasDemoData) return null;

  return (
    <>
      <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-warning/25 bg-warning/[0.06] px-4 py-3 sm:flex-row sm:items-center">
        <div className="flex flex-1 items-start gap-3">
          <FlaskConical className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          <p className="text-sm text-ink-muted">
            <span className="font-medium text-ink">Modo demonstração.</span> Os lançamentos, metas e cartões marcados como
            demonstração são fictícios e servem só para explorar o app.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="self-start rounded-lg border border-warning/30 px-3 py-1.5 text-xs font-medium text-warning transition hover:bg-warning/10 sm:self-auto"
        >
          Limpar dados fictícios
        </button>
      </div>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Limpar dados de demonstração?"
        message="Todos os registros fictícios (transações, metas e cartões) serão removidos. O que você cadastrou continua salvo. Você pode recarregar a demonstração em Configurações."
        confirmLabel="Limpar demonstração"
        onConfirm={async () => {
          try {
            const n = await clearDemoData();
            toast.success(`${n} registros de demonstração removidos.`);
          } catch {
            toast.error('Não foi possível limpar os dados. Tente novamente.');
          }
        }}
      />
    </>
  );
}
