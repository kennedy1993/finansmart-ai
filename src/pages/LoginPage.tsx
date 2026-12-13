import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CircleAlert, LogIn } from 'lucide-react';
import { loginFormSchema, type LoginFormValues } from '@/domain/schemas';
import { useAuth } from '@/hooks/useAuth';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({ resolver: zodResolver(loginFormSchema), defaultValues: { email: '', password: '' } });

  const from = (location.state as { from?: string } | null)?.from ?? '/';

  const onSubmit = async (v: LoginFormValues) => {
    setError(null);
    try {
      await login(v.email.trim(), v.password);
      navigate(from, { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível entrar.');
    }
  };

  return (
    <AuthLayout title="Entrar" description="Acesse sua conta para ver suas finanças.">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
        {error && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-expense/30 bg-expense/10 px-3.5 py-3 text-sm text-expense-text">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {error}
          </div>
        )}
        <Field label="E-mail" error={errors.email?.message}>
          {(p) => <Input {...p} {...register('email')} type="email" autoComplete="email" inputMode="email" placeholder="voce@exemplo.com" autoFocus />}
        </Field>
        <Field label="Senha" error={errors.password?.message}>
          {(p) => <PasswordInput {...p} {...register('password')} autoComplete="current-password" placeholder="Sua senha" />}
        </Field>
        <Button type="submit" size="lg" icon={LogIn} loading={isSubmitting} className="mt-2 w-full">
          Entrar
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-muted">
        Ainda não tem conta?{' '}
        <Link to="/criar-conta" className="font-medium text-accent hover:underline">
          Criar conta grátis
        </Link>
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm">
        <Link to="/esqueci-senha" className="text-accent hover:underline">Esqueci minha senha</Link>
        <Link to="/verificar-email" className="text-accent hover:underline">Reenviar confirmação de e-mail</Link>
      </div>
    </AuthLayout>
  );
}
