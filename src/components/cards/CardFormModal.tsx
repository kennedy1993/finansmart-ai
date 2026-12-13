import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ShieldCheck } from 'lucide-react';
import { type CardFormInput, cardFormSchema, type CardFormValues } from '@/domain/schemas';
import type { CardBrand, CardTheme, CreditCard } from '@/domain/types';
import { useFinance } from '@/hooks/useFinance';
import { useToast } from '@/hooks/useToast';
import { formatMoneyInput, parseMoneyInput } from '@/utils/format';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { CARD_BRANDS, CARD_THEMES, CreditCardVisual } from './CreditCardVisual';
import { cn } from '@/utils/cn';

function toValues(card?: CreditCard | null): CardFormInput {
  return {
    name: card?.name ?? '',
    brand: card?.brand ?? 'mastercard',
    theme: card?.theme ?? 'violet',
    limit: card ? formatMoneyInput(card.limit) : '',
    usedLimit: card ? formatMoneyInput(card.usedLimit) : '0,00',
    closingDay: card?.closingDay ?? 1,
    dueDay: card?.dueDay ?? 10,
  };
}

export function CardFormModal({ open, onClose, card }: { open: boolean; onClose: () => void; card?: CreditCard | null }) {
  const { addCard, updateCard } = useFinance();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CardFormInput, unknown, CardFormValues>({ resolver: zodResolver(cardFormSchema), defaultValues: toValues(card) });

  useEffect(() => {
    if (open) reset(toValues(card));
  }, [open, card, reset]);

  const watched = useWatch({ control });
  const preview = {
    name: watched.name?.trim() || 'Meu cartão',
    brand: (watched.brand ?? 'mastercard') as CardBrand,
    theme: (watched.theme ?? 'violet') as CardTheme,
    limit: parseMoneyInput(watched.limit ?? '') ?? 0,
    usedLimit: parseMoneyInput(watched.usedLimit ?? '') ?? 0,
  };

  const onSubmit = async (v: CardFormValues) => {
    const input = {
      name: v.name.trim(),
      brand: v.brand,
      theme: v.theme,
      limit: parseMoneyInput(v.limit) ?? 0,
      usedLimit: parseMoneyInput(v.usedLimit) ?? 0,
      closingDay: v.closingDay,
      dueDay: v.dueDay,
    };
    try {
      if (card) await updateCard(card, input);
      else await addCard(input);
      toast.success(card ? 'Cartão atualizado.' : 'Cartão adicionado.');
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível salvar o cartão.');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={card ? 'Editar cartão' : 'Novo cartão'} size="lg">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-6 md:grid-cols-[1fr_1.1fr]">
        <div className="order-2 md:order-1">
          <CreditCardVisual card={preview} />
          <div className="mt-4 flex gap-2.5 rounded-xl border border-line bg-surface-2/60 p-3 text-xs text-ink-muted">
            <ShieldCheck className="size-4 shrink-0 text-income-text" aria-hidden />
            Por segurança, o FinanSmart não pede nem armazena número do cartão, CVV ou senhas. Só os dados de controle de limite.
          </div>
        </div>
        <div className="order-1 grid content-start gap-4 md:order-2">
          <Field label="Nome do cartão" error={errors.name?.message}>
            {(p) => <Input {...p} {...register('name')} placeholder="Ex.: Cartão principal" data-autofocus autoComplete="off" />}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Bandeira" error={errors.brand?.message}>
              {(p) => (
                <Select {...p} {...register('brand')}>
                  {Object.entries(CARD_BRANDS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </Select>
              )}
            </Field>
            <div>
              <p className="label">Cor</p>
              <div className="flex h-11 items-center gap-2" role="radiogroup" aria-label="Cor do cartão">
                {(Object.keys(CARD_THEMES) as CardTheme[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={preview.theme === t}
                    aria-label={CARD_THEMES[t].label}
                    onClick={() => setValue('theme', t)}
                    className={cn(
                      'size-7 rounded-full bg-gradient-to-br ring-offset-2 ring-offset-surface transition',
                      CARD_THEMES[t].cls,
                      preview.theme === t ? 'ring-2 ring-accent' : 'hover:scale-110',
                    )}
                  />
                ))}
              </div>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Limite total (R$)" error={errors.limit?.message}>
              {(p) => <Input {...p} {...register('limit')} inputMode="decimal" placeholder="5.000,00" />}
            </Field>
            <Field label="Limite utilizado (R$)" error={errors.usedLimit?.message}>
              {(p) => <Input {...p} {...register('usedLimit')} inputMode="decimal" placeholder="0,00" />}
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Dia de fechamento" error={errors.closingDay?.message}>
              {(p) => <Input {...p} {...register('closingDay')} type="number" min={1} max={31} inputMode="numeric" />}
            </Field>
            <Field label="Dia de vencimento" error={errors.dueDay?.message}>
              {(p) => <Input {...p} {...register('dueDay')} type="number" min={1} max={31} inputMode="numeric" />}
            </Field>
          </div>
          <div className="mt-2 flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>Cancelar</Button>
            <Button type="submit" loading={isSubmitting}>{card ? 'Salvar alterações' : 'Adicionar cartão'}</Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
