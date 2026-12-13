import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { CircleAlert, MailCheck } from 'lucide-react';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { emailOnlyFormSchema, type EmailOnlyFormValues } from '@/domain/schemas';
import { authService } from '@/services/authService';

type VerificationState = 'idle' | 'checking' | 'verified' | 'invalid';

export default function VerifyEmailPage() {
  const location = useLocation();
  const initialEmail = (location.state as { email?: string } | null)?.email ?? '';
  const [token] = useState(() => window.location.hash.slice(1));
  const [verification, setVerification] = useState<VerificationState>(token ? 'checking' : 'idle');
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const started = useRef(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<EmailOnlyFormValues>({
    resolver: zodResolver(emailOnlyFormSchema),
    defaultValues: { email: initialEmail },
  });

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    void authService
      .verifyEmail(token)
      .then(() => setVerification('verified'))
      .catch((error: unknown) => {
        setVerificationError(error instanceof Error ? error.message : 'Não foi possível confirmar o e-mail.');
        setVerification('invalid');
      });
  }, [token]);

  const onResend = async (values: EmailOnlyFormValues) => {
    setResendError(null);
    setResendMessage(null);
    try {
      await authService.resendVerification(values.email);
      setResendMessage('Se houver uma conta pendente com esse endereço, enviaremos um novo link.');
    } catch (error) {
      setResendError(error instanceof Error ? error.message : 'Não foi possível solicitar outro link.');
    }
  };

  return (
    <AuthLayout title="Confirme seu e-mail" description="A confirmação ativa sua conta e protege o acesso.">
      {verification === 'checking' && <p role="status" className="text-sm text-ink-muted">Validando o link…</p>}
      {verification === 'verified' && (
        <div className="grid gap-4">
          <div className="flex items-start gap-3 rounded-xl border border-income/25 bg-income/[0.06] p-4 text-sm text-ink-muted">
            <MailCheck className="mt-0.5 size-5 shrink-0 text-income-text" aria-hidden />
            <p>E-mail confirmado. Agora entre com sua conta para acessar o FinanSmart AI.</p>
          </div>
          <Link to="/entrar" className="text-center text-sm font-medium text-accent hover:underline">Ir para Entrar</Link>
        </div>
      )}
      {verificationError && (
        <div role="alert" className="mb-4 flex items-start gap-2.5 rounded-xl border border-expense/30 bg-expense/10 px-3.5 py-3 text-sm text-expense-text">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {verificationError}
        </div>
      )}
      {(verification === 'idle' || verification === 'invalid') && (
        <>
          <p className="mb-4 text-sm text-ink-muted">
            {verification === 'invalid'
              ? 'Você pode solicitar um novo link abaixo.'
              : 'Após criar a conta, usamos seu e-mail para enviar um link de confirmação.'}
          </p>
          {resendError && <p className="mb-3 text-sm text-expense-text" role="alert">{resendError}</p>}
          {resendMessage && <p className="mb-3 text-sm text-income-text" role="status">{resendMessage}</p>}
          <form onSubmit={handleSubmit(onResend)} noValidate className="grid gap-4">
            <Field label="E-mail" error={errors.email?.message}>
              {(p) => <Input {...p} {...register('email')} type="email" autoComplete="email" inputMode="email" />}
            </Field>
            <Button type="submit" loading={isSubmitting} className="w-full">Reenviar confirmação</Button>
          </form>
        </>
      )}
      <p className="mt-6 text-center text-sm text-ink-muted">
        <Link to="/entrar" className="font-medium text-accent hover:underline">Voltar para Entrar</Link>
      </p>
    </AuthLayout>
  );
}
