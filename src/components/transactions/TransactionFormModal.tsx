import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { TriangleAlert } from 'lucide-react';
import { categoriesFor, PAYMENT_METHODS } from '@/domain/categories';
import { transactionFormSchema, type TransactionFormValues } from '@/domain/schemas';
import type { PaymentMethod, Transaction, TransactionInput } from '@/domain/types';
import { useFinance } from '@/hooks/useFinance';
import { useToast } from '@/hooks/useToast';
import { formatBRL, formatDate, formatMoneyInput, parseMoneyInput } from '@/utils/format';
import { todayISO } from '@/utils/date';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Feedback';
import { Modal } from '@/components/ui/Modal';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Transação em edição. */
  transaction?: Transaction | null;
  /** Valores iniciais para uma nova transação (ex.: rascunho do assistente). */
  initial?: Partial<TransactionInput>;
  onSaved?: (t: Transaction) => void;
}

function toFormValues(src: Partial<TransactionInput> | undefined): TransactionFormValues {
  const type = src?.type ?? 'expense';
  return {
    type,
    description: src?.description ?? '',
    amount: src?.amount ? formatMoneyInput(src.amount) : '',
    category: src?.category ?? (type === 'income' ? 'salario' : 'alimentacao'),
    date: src?.date ?? todayISO(),
    paymentMethod: src?.paymentMethod ?? 'pix',
    notes: src?.notes ?? '',
  };
}

export function TransactionFormModal({ open, onClose, transaction, initial, onSaved }: Props) {
  const { addTransaction, updateTransaction, findDuplicateTransaction } = useFinance();
  const toast = useToast();
  const isEdit = Boolean(transaction);
  const [duplicate, setDuplicate] = useState<Transaction | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues: toFormValues(transaction ?? initial),
  });

  useEffect(() => {
    if (open) {
      reset(toFormValues(transaction ?? initial));
      setDuplicate(null);
    }
  }, [open, transaction, initial, reset]);

  const type = useWatch({ control, name: 'type' });
  const category = useWatch({ control, name: 'category' });
  const categories = categoriesFor(type);

  useEffect(() => {
    if (!categories.some((c) => c.id === category)) setValue('category', categories[0].id);
  }, [type, category, categories, setValue]);

  const submit = async (values: TransactionFormValues, force = false) => {
    const input: TransactionInput = {
      type: values.type,
      description: values.description.trim(),
      amount: parseMoneyInput(values.amount) ?? 0,
      category: values.category,
      date: values.date,
      paymentMethod: values.paymentMethod as PaymentMethod,
      notes: values.notes?.trim() || undefined,
    };
    if (!force) {
      const dup = findDuplicateTransaction(input, transaction?.id);
      if (dup) {
        setDuplicate(dup);
        return;
      }
    }
    try {
      // Ao editar, o registro deixa de ser "demo": passa a ser um dado do usuário.
      const saved = isEdit && transaction ? await updateTransaction(transaction, { ...input, isDemo: undefined }) : await addTransaction(input);
      toast.success(isEdit ? 'Transação atualizada.' : `${input.type === 'income' ? 'Receita' : 'Despesa'} de ${formatBRL(input.amount)} registrada.`);
      onSaved?.(saved);
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível salvar a transação.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Editar transação' : 'Nova transação'}
      description={isEdit ? 'Atualize as informações do lançamento.' : 'Registre uma receita ou despesa.'}
    >
      <form onSubmit={handleSubmit((v) => submit(v))} noValidate className="grid gap-4">
        <Segmented
          label="Tipo de transação"
          value={type}
          onChange={(v) => setValue('type', v, { shouldValidate: false })}
          options={[
            { value: 'expense', label: 'Despesa' },
            { value: 'income', label: 'Receita' },
          ]}
          className="w-full"
        />

        <Field label="Descrição" error={errors.description?.message}>
          {(p) => <Input {...p} {...register('description')} placeholder="Ex.: Supermercado" autoComplete="off" data-autofocus />}
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Valor (R$)" error={errors.amount?.message}>
            {(p) => <Input {...p} {...register('amount')} inputMode="decimal" placeholder="0,00" autoComplete="off" />}
          </Field>
          <Field label="Data" error={errors.date?.message}>
            {(p) => <Input {...p} {...register('date')} type="date" />}
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Categoria" error={errors.category?.message}>
            {(p) => (
              <Select {...p} {...register('category')}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Forma de pagamento" error={errors.paymentMethod?.message}>
            {(p) => (
              <Select {...p} {...register('paymentMethod')}>
                {Object.entries(PAYMENT_METHODS).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>

        <Field label="Observação (opcional)" error={errors.notes?.message}>
          {(p) => <Textarea {...p} {...register('notes')} rows={2} placeholder="Algum detalhe para lembrar depois" />}
        </Field>

        {duplicate && (
          <div className="flex gap-3 rounded-xl border border-warning/30 bg-warning/[0.07] p-3.5" role="alert">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
            <div className="text-sm">
              <p className="font-medium text-ink">Possível lançamento duplicado</p>
              <p className="mt-0.5 text-ink-muted">
                Já existe "{duplicate.description}" de {formatBRL(duplicate.amount)} em {formatDate(duplicate.date)}. Deseja salvar mesmo assim?
              </p>
              <div className="mt-3 flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => setDuplicate(null)}>
                  Revisar
                </Button>
                <Button size="sm" onClick={handleSubmit((v) => submit(v, true))} loading={isSubmitting}>
                  Salvar mesmo assim
                </Button>
              </div>
            </div>
          </div>
        )}

        <div className="mt-2 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={isSubmitting} disabled={Boolean(duplicate)}>
            {isEdit ? 'Salvar alterações' : 'Adicionar'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
