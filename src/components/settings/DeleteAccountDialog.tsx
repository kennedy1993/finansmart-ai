import { type FormEvent, useEffect, useState } from 'react';
import { TriangleAlert, UserX } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';

/** Exclusão definitiva da conta: exige a senha atual. */
export function DeleteAccountDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { deleteAccount } = useAuth();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setPassword('');
      setError(null);
    }
  }, [open]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError('Informe sua senha.');
      return;
    }
    setBusy(true);
    try {
      await deleteAccount(password);
      toast.success('Sua conta e todos os dados foram excluídos.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível excluir a conta.');
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={busy ? () => undefined : onClose} title="Excluir conta?" size="sm">
      <form onSubmit={onSubmit} noValidate>
        <div className="flex gap-3">
          <div className="h-fit rounded-full bg-expense/15 p-2 text-expense-text">
            <TriangleAlert className="size-5" aria-hidden />
          </div>
          <p className="text-sm leading-relaxed text-ink-muted">
            Todos os seus dados serão apagados do servidor. <strong className="text-ink">Essa ação não pode ser desfeita.</strong>
          </p>
        </div>
        <Field label="Confirme sua senha" error={error ?? undefined} className="mt-5">
          {(p) => (
            <PasswordInput
              {...p}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              data-autofocus
            />
          )}
        </Field>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" variant="danger" icon={UserX} loading={busy}>
            Excluir conta
          </Button>
        </div>
      </form>
    </Modal>
  );
}
