import { Suspense } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { CloudOff, LoaderCircle } from 'lucide-react';
import { FinanceProvider } from '@/context/FinanceContext';
import { useAuth } from '@/hooks/useAuth';
import { AppLayout } from '@/components/layout/AppLayout';
import { Logo } from '@/components/layout/Logo';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/Feedback';

function FullScreen({ children }: { children: React.ReactNode }) {
  return <div className="grid min-h-dvh place-items-center px-4">{children}</div>;
}

function SessionLoader() {
  return (
    <FullScreen>
      <div className="flex flex-col items-center gap-5" role="status">
        <Logo />
        <LoaderCircle className="size-5 animate-spin text-ink-subtle" aria-hidden />
        <span className="sr-only">Carregando…</span>
      </div>
    </FullScreen>
  );
}

function ServerUnavailable({ onRetry }: { onRetry: () => void }) {
  return (
    <FullScreen>
      <EmptyState
        icon={CloudOff}
        title="Não foi possível conectar ao servidor"
        description="Verifique sua conexão e tente novamente."
        action={<Button onClick={onRetry}>Tentar novamente</Button>}
      />
    </FullScreen>
  );
}

/** Rotas do app: exigem sessão. Os dados são carregados por usuário (key = id). */
export function RequireAuth() {
  const { status, user, retry } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <SessionLoader />;
  if (status === 'error') return <ServerUnavailable onRetry={retry} />;
  if (status === 'anonymous' || !user) {
    return <Navigate to="/entrar" replace state={{ from: location.pathname + location.search }} />;
  }
  return (
    <FinanceProvider key={user.id}>
      <AppLayout />
    </FinanceProvider>
  );
}

/** Telas de entrada: quem já está logado vai direto para o dashboard. */
export function PublicOnly() {
  const { status, retry } = useAuth();
  if (status === 'loading') return <SessionLoader />;
  if (status === 'error') return <ServerUnavailable onRetry={retry} />;
  if (status === 'authenticated') return <Navigate to="/" replace />;
  return (
    <Suspense fallback={<SessionLoader />}>
      <Outlet />
    </Suspense>
  );
}
