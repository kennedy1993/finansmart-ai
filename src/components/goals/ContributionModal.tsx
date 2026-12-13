import { type FormEvent, useEffect, useState } from 'react';
import type { Goal } from '@/domain/types';
import { useFinance } from '@/hooks/useFinance';
import { useToast } from '@/hooks/useToast';
import { roundMoney } from '@/lib/finance';
import { formatBRL, parseMoneyInput } from '@/utils/format';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { Segmented } from '@/components/ui/Feedback';

/** Adiciona ou retira valor do acumulado de uma meta. */
export function ContributionModal({ goal, onClose }: { goal: Goal | null; onClose: () => void }) {
  const { updateGoal } = useFinance();
  const toast = useToast();
  const [mode, setMode] = useState<'add' | 'withdraw'>('add');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (goal) {
      setMode('add');
      setValue('');
      setError(null);
    }
  }, [goal]);

  if (!goal) return null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const amount = parseMoneyInput(value);
    if (amount === null || amount <= 0) {
      setError('Informe um valor maior que zero.');
      return;
    }
    if (mode === 'withdraw' && amount > goal.currentAmount) {
      setError(`Você só pode retirar até ${formatBRL(goal.currentAmount)}.`);
      return;
    }
    setBusy(true);
    try {
      const next = roundMoney(goal.currentAmount + (mode === 'add' ? amount : -amount));
      const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = goal;
      await updateGoal(goal, { ...rest, currentAmount: next });
      toast.success(mode === 'add' ? `${formatBRL(amount)} adicionados à meta "${goal.name}".` : `${formatBRL(amount)} retirados da meta.`);
      onClose();
    } catch {
      toast.error('Não foi possível atualizar a meta.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={`Movimentar "${goal.name}"`} description={`Acumulado atual: ${formatBRL(goal.currentAmount)}`} size="sm">
      <form onSubmit={submit} noValidate className="grid gap-4">
        <Segmented
          label="Tipo de movimentação"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'add', label: 'Guardar' },
            { value: 'withdraw', label: 'Retirar' },
          ]}
          className="w-full"
        />
        <Field label="Valor (R$)" error={error ?? undefined}>
          {(p) => (
            <Input {...p} value={value} onChange={(e) => { setValue(e.target.value); setError(null); }} inputMode="decimal" placeholder="0,00" data-autofocus />
          )}
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" loading={busy}>Confirmar</Button>
        </div>
      </form>
    </Modal>
  );
}
