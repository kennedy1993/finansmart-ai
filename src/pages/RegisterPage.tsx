import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { CircleAlert, UserPlus } from 'lucide-react';
import { registerFormSchema, type RegisterFormValues } from '@/domain/schemas';
import { useAuth } from '@/hooks/useAuth';
import { ApiError } from '@/services/api/client';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';

export default function RegisterPage() {
  const { register: createAccount } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [deliveryFailed, setDeliveryFailed] = useState(false);
  const {
    register,
    handleSubmit,
    getValues,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '', withDemo: true, acceptTerms: false },
  });

  const onSubmit = async (v: RegisterFormValues) => {
    setError(null);
    setDeliveryFailed(false);
    try {
      await createAccount({
        name: v.name.trim(),
        email: v.email.trim(),
        password: v.password,
        withDemo: v.withDemo,
        acceptTerms: v.acceptTerms,
      });
      navigate('/verificar-email', { replace: true, state: { email: v.email.trim() } });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'EMAIL_DELIVERY_FAILED') setDeliveryFailed(true);
      // Erros de campo vindos do servidor (ex.: e-mail já cadastrado) aparecem no próprio campo.
      if (e instanceof ApiError && e.fields) {
        for (const [field, message] of Object.entries(e.fields)) {
          if (field === 'name' || field === 'email' || field === 'password') setFieldError(field, { message });
        }
        if (Object.keys(e.fields).some((f) => f === 'name' || f === 'email' || f === 'password')) return;
      }
      setError(e instanceof Error ? e.message : 'Não foi possível criar a conta.');
    }
  };

  return (
    <AuthLayout title="Criar conta" description="Leva menos de um minuto. Sem cartão de crédito.">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
        {error && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-expense/30 bg-expense/10 px-3.5 py-3 text-sm text-expense-text">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {error}
          </div>
        )}
        {deliveryFailed && (
          <p className="-mt-2 text-sm text-ink-muted">
            A conta pode ter sido criada. <Link to="/verificar-email" state={{ email: getValues('email') }} className="font-medium text-accent hover:underline">Tente reenviar a confirmação</Link>.
          </p>
        )}
        <Field label="Nome" error={errors.name?.message}>
          {(p) => <Input {...p} {...register('name')} autoComplete="name" placeholder="Como podemos te chamar?" autoFocus />}
        </Field>
        <Field label="E-mail" error={errors.email?.message}>
          {(p) => <Input {...p} {...register('email')} type="email" autoComplete="email" inputMode="email" placeholder="voce@exemplo.com" />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Senha" error={errors.password?.message} hint="Mínimo de 8 caracteres.">
            {(p) => <PasswordInput {...p} {...register('password')} autoComplete="new-password" />}
          </Field>
          <Field label="Confirmar senha" error={errors.confirmPassword?.message}>
            {(p) => <PasswordInput {...p} {...register('confirmPassword')} autoComplete="new-password" />}
          </Field>
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface-2/50 p-3.5 text-sm">
          <input type="checkbox" {...register('withDemo')} className="mt-0.5 size-4 accent-[var(--color-accent)]" />
          <span>
            <span className="font-medium text-ink">Começar com dados de demonstração</span>
            <span className="mt-0.5 block text-xs text-ink-muted">Transações, metas e cartões fictícios para explorar o app. Dá para apagar com um clique.</span>
          </span>
        </label>

        <div>
          <label className="flex cursor-pointer items-start gap-3 text-sm text-ink-muted">
            <input
              type="checkbox"
              {...register('acceptTerms')}
              aria-invalid={errors.acceptTerms ? true : undefined}
              className="mt-0.5 size-4 accent-[var(--color-accent)]"
            />
            <span>
              Li e aceito os <Link to="/termos" className="font-medium text-accent hover:underline">Termos de Uso</Link> e declaro estar ciente da{' '}
              <Link to="/privacidade" className="font-medium text-accent hover:underline">Política de Privacidade</Link>. O assistente é educativo e não substitui aconselhamento financeiro.
            </span>
          </label>
          {errors.acceptTerms && (
            <p className="mt-1.5 text-xs text-expense-text" role="alert">
              {errors.acceptTerms.message}
            </p>
          )}
        </div>

        <Button type="submit" size="lg" icon={UserPlus} loading={isSubmitting} className="mt-2 w-full">
          Criar conta
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-muted">
        Já tem conta?{' '}
        <Link to="/entrar" className="font-medium text-accent hover:underline">
          Entrar
        </Link>
      </p>
    </AuthLayout>
  );
}
