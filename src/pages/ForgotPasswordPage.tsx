import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { CircleAlert, Mail } from 'lucide-react';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { emailOnlyFormSchema, type EmailOnlyFormValues } from '@/domain/schemas';
import { authService } from '@/services/authService';

export default function ForgotPasswordPage() {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<EmailOnlyFormValues>({ resolver: zodResolver(emailOnlyFormSchema), defaultValues: { email: '' } });

  const onSubmit = async ({ email }: EmailOnlyFormValues) => {
    setError(null);
    setMessage(null);
    try {
      await authService.requestPasswordReset(email);
      setMessage('Se houver uma conta verificada com esse endereço, enviaremos instruções para redefinir a senha.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível solicitar a redefinição.');
    }
  };

  return (
    <AuthLayout title="Recuperar senha" description="Enviaremos um link para criar uma nova senha.">
      {error && (
        <div role="alert" className="mb-4 flex items-start gap-2.5 rounded-xl border border-expense/30 bg-expense/10 px-3.5 py-3 text-sm text-expense-text">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {error}
        </div>
      )}
      {message ? (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-income/25 bg-income/[0.06] p-4 text-sm text-ink-muted">
          <Mail className="mt-0.5 size-5 shrink-0 text-income-text" aria-hidden />
          <p>{message} Verifique também a pasta de spam.</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <Field label="E-mail da conta" error={errors.email?.message}>
            {(p) => <Input {...p} {...register('email')} type="email" autoComplete="email" inputMode="email" autoFocus />}
          </Field>
          <Button type="submit" loading={isSubmitting} className="w-full">Enviar instruções</Button>
        </form>
      )}
      <p className="mt-6 text-center text-sm text-ink-muted">
        <Link to="/entrar" className="font-medium text-accent hover:underline">Voltar para Entrar</Link>
      </p>
    </AuthLayout>
  );
}
