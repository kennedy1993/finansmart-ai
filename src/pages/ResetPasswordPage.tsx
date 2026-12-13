import { useEffect, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { CircleAlert, ShieldCheck } from 'lucide-react';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { passwordResetFormSchema, type PasswordResetFormValues } from '@/domain/schemas';
import { authService } from '@/services/authService';

export default function ResetPasswordPage() {
  const [token] = useState(() => window.location.hash.slice(1));
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PasswordResetFormValues>({
    resolver: zodResolver(passwordResetFormSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  }, [token]);

  const onSubmit = async (values: PasswordResetFormValues) => {
    setError(null);
    try {
      if (!token) throw new Error('O link de recuperação está ausente. Solicite uma nova mensagem.');
      await authService.resetPassword(token, values.password);
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível redefinir a senha.');
    }
  };

  return (
    <AuthLayout title="Criar nova senha" description="Escolha uma senha com pelo menos 8 caracteres.">
      {error && (
        <div role="alert" className="mb-4 flex items-start gap-2.5 rounded-xl border border-expense/30 bg-expense/10 px-3.5 py-3 text-sm text-expense-text">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {error}
        </div>
      )}
      {done ? (
        <div className="grid gap-4">
          <div role="status" className="flex items-start gap-3 rounded-xl border border-income/25 bg-income/[0.06] p-4 text-sm text-ink-muted">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-income-text" aria-hidden />
            <p>Senha alterada. Por segurança, encerrei as sessões anteriores.</p>
          </div>
          <Link to="/entrar" className="text-center text-sm font-medium text-accent hover:underline">Entrar com a nova senha</Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <Field label="Nova senha" error={errors.password?.message} hint="Mínimo de 8 caracteres.">
            {(p) => <PasswordInput {...p} {...register('password')} autoComplete="new-password" autoFocus />}
          </Field>
          <Field label="Confirmar nova senha" error={errors.confirmPassword?.message}>
            {(p) => <PasswordInput {...p} {...register('confirmPassword')} autoComplete="new-password" />}
          </Field>
          <Button type="submit" loading={isSubmitting} className="w-full">Salvar nova senha</Button>
          {!token && (
            <Link to="/esqueci-senha" className="text-center text-sm text-accent hover:underline">Solicitar outro link</Link>
          )}
        </form>
      )}
    </AuthLayout>
  );
}
