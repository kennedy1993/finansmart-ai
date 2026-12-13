import { NavLink } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { NAV_ITEMS } from '@/app/navigation';
import { cn } from '@/utils/cn';
import { Logo } from './Logo';

export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-surface/50 px-4 py-6 backdrop-blur-xl lg:flex">
      <div className="px-2">
        <Logo />
      </div>
      <nav className="mt-8 flex flex-1 flex-col gap-1" aria-label="Navegação principal">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              cn(
                'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                isActive ? 'bg-surface-3 text-ink' : 'text-ink-muted hover:bg-surface-2 hover:text-ink',
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-gradient-to-b from-accent to-accent-blue" aria-hidden />}
                <Icon className={cn('size-[18px]', isActive ? 'text-accent' : 'text-ink-subtle group-hover:text-ink-muted')} aria-hidden />
                {label}
                {to === '/assistente' && (
                  <span className="ml-auto rounded-md bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold text-accent">IA</span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="rounded-xl border border-line bg-surface-2/60 p-3.5">
        <div className="flex items-center gap-2 text-xs font-medium text-ink">
          <ShieldCheck className="size-4 text-income-text" aria-hidden />
          Dados no seu navegador
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-ink-subtle">
          Nenhuma conexão bancária. Suas informações ficam salvas apenas neste dispositivo.
        </p>
      </div>
    </aside>
  );
}
