import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { goalFormSchema, type GoalFormValues } from '@/domain/schemas';
import type { Goal } from '@/domain/types';
import { useFinance } from '@/hooks/useFinance';
import { useToast } from '@/hooks/useToast';
import { formatMoneyInput, parseMoneyInput } from '@/utils/format';
import { Button } from '@/components/ui/Button';
import { Field, Input, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';

function toValues(goal?: Goal | null): GoalFormValues {
  return {
    name: goal?.name ?? '',
    description: goal?.description ?? '',
    targetAmount: goal ? formatMoneyInput(goal.targetAmount) : '',
    currentAmount: goal ? formatMoneyInput(goal.currentAmount) : '0,00',
    deadline: goal?.deadline ?? '',
  };
}

export function GoalFormModal({ open, onClose, goal }: { open: boolean; onClose: () => void; goal?: Goal | null }) {
  const { addGoal, updateGoal } = useFinance();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<GoalFormValues>({ resolver: zodResolver(goalFormSchema), defaultValues: toValues(goal) });

  useEffect(() => {
    if (open) reset(toValues(goal));
  }, [open, goal, reset]);

  const onSubmit = async (v: GoalFormValues) => {
    const input = {
      name: v.name.trim(),
      description: v.description?.trim() || undefined,
      targetAmount: parseMoneyInput(v.targetAmount) ?? 0,
      currentAmount: parseMoneyInput(v.currentAmount) ?? 0,
      deadline: v.deadline || undefined,
    };
    try {
      if (goal) await updateGoal(goal, input);
      else await addGoal(input);
      toast.success(goal ? 'Meta atualizada.' : 'Meta criada! Bora conquistar. 🎯');
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível salvar a meta.');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={goal ? 'Editar meta' : 'Nova meta'} description="Defina um objetivo e acompanhe seu progresso.">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
        <Field label="Nome da meta" error={errors.name?.message}>
          {(p) => <Input {...p} {...register('name')} placeholder="Ex.: Reserva de emergência" data-autofocus autoComplete="off" />}
        </Field>
        <Field label="Descrição (opcional)" error={errors.description?.message}>
          {(p) => <Textarea {...p} {...register('description')} rows={2} placeholder="Por que esse objetivo é importante para você?" />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Valor desejado (R$)" error={errors.targetAmount?.message}>
            {(p) => <Input {...p} {...register('targetAmount')} inputMode="decimal" placeholder="10.000,00" />}
          </Field>
          <Field label="Valor já acumulado (R$)" error={errors.currentAmount?.message}>
            {(p) => <Input {...p} {...register('currentAmount')} inputMode="decimal" placeholder="0,00" />}
          </Field>
        </div>
        <Field label="Prazo (opcional)" error={errors.deadline?.message} hint="Com um prazo, calculamos quanto guardar por mês.">
          {(p) => <Input {...p} {...register('deadline')} type="date" />}
        </Field>
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" loading={isSubmitting}>{goal ? 'Salvar alterações' : 'Criar meta'}</Button>
        </div>
      </form>
    </Modal>
  );
}
