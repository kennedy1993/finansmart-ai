import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BrainCircuit, LockKeyhole, ShieldCheck, Target } from 'lucide-react';
import { Logo } from '@/components/layout/Logo';

const HIGHLIGHTS = [
  { icon: BrainCircuit, title: 'Assistente financeiro', text: 'Pergunte em português e receba respostas calculadas sobre os seus números.' },
  { icon: Target, title: 'Metas e relatórios', text: 'Acompanhe para onde vai o dinheiro e quanto falta para cada objetivo.' },
  { icon: LockKeyhole, title: 'Seus dados, sua conta', text: 'Acesso protegido por senha. Sem conexão bancária e sem dados de cartão.' },
];

/** Estrutura das telas de entrada: painel da marca (desktop) + formulário. */
export function AuthLayout({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <aside className="relative hidden w-[44%] max-w-xl flex-col justify-between overflow-hidden border-r border-line bg-surface/50 p-10 lg:flex">
        <div className="pointer-events-none absolute -top-32 -left-32 size-96 rounded-full bg-accent/20 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -right-24 bottom-0 size-80 rounded-full bg-accent-blue/15 blur-3xl" aria-hidden />
        <Logo />
        <div className="relative">
          <h2 className="text-3xl leading-tight font-semibold tracking-tight text-ink">
            Organize suas finanças com{' '}
            <span className="bg-gradient-to-r from-accent to-accent-blue bg-clip-text text-transparent">inteligência</span>.
          </h2>
          <ul className="mt-8 space-y-5">
            {HIGHLIGHTS.map(({ icon: Icon, title: t, text }) => (
              <li key={t} className="flex gap-3.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-line bg-surface-2 text-accent">
                  <Icon className="size-[18px]" aria-hidden />
                </span>
                <div>
                  <p className="text-sm font-medium text-ink">{t}</p>
                  <p className="mt-0.5 text-sm text-ink-muted">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative flex items-center gap-2 text-xs text-ink-subtle">
          <ShieldCheck className="size-4 text-income-text" aria-hidden />
          Conteúdo educativo. Não constitui aconselhamento financeiro profissional.
        </p>
      </aside>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
        <div className="animate-fade-up w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
          <p className="mt-1.5 text-sm text-ink-muted">{description}</p>
          <div className="mt-8">{children}</div>
          <p className="mt-8 text-center text-xs text-ink-subtle">
            <Link to="/privacidade" className="hover:text-ink">Política de Privacidade</Link>
            <span className="px-2">·</span>
            <Link to="/termos" className="hover:text-ink">Termos de Uso</Link>
          </p>
        </div>
      </main>
    </div>
  );
}
