import { Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { CircleAlert } from 'lucide-react';
import { useFinance } from '@/hooks/useFinance';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/Feedback';
import { DemoBanner } from './DemoBanner';
import { Logo } from './Logo';
import { MobileNav } from './MobileNav';
import { PageSkeleton } from './PageSkeleton';
import { Sidebar } from './Sidebar';

export function AppLayout() {
  const { status, error, reload } = useFinance();
  const location = useLocation();
  const isAssistant = location.pathname.startsWith('/assistente');

  return (
    <div className="flex min-h-dvh">
      <a
        href="#conteudo"
        className="sr-only z-50 rounded-lg bg-accent px-3 py-2 text-sm text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Pular para o conteúdo
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center border-b border-line bg-base/80 px-4 py-3 backdrop-blur-xl lg:hidden">
          <Logo />
        </header>
        <main id="conteudo" className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-28 sm:px-6 lg:px-10 lg:pt-10 lg:pb-12">
          {!isAssistant && status === 'ready' && <DemoBanner />}
          {status === 'loading' && <PageSkeleton />}
          {status === 'error' && (
            <EmptyState
              icon={CircleAlert}
              title="Não foi possível carregar seus dados"
              description={error ?? 'Verifique se o armazenamento do navegador está habilitado.'}
              action={<Button onClick={() => void reload()}>Tentar novamente</Button>}
            />
          )}
          {status === 'ready' && (
            <Suspense fallback={<PageSkeleton />}>
              <div key={location.pathname} className="animate-fade-up">
                <Outlet />
              </div>
            </Suspense>
          )}
        </main>
      </div>
      <MobileNav />
    </div>
  );
}
