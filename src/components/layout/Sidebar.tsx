import { NavLink } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { NAV_ITEMS } from '@/app/navigation';
import { cn } from '@/utils/cn';
import { Logo } from './Logo';

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '')).toUpperCase() || '?';
}

export function Sidebar() {
  const { user, logout } = useAuth();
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
      {user && (
        <div className="flex items-center gap-3 rounded-xl border border-line bg-surface-2/60 p-3">
          <span
            className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-accent to-accent-blue text-xs font-semibold text-white"
            aria-hidden
          >
            {initials(user.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink">{user.name}</p>
            <p className="truncate text-[11px] text-ink-subtle">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-ink-subtle transition hover:bg-surface-3 hover:text-ink"
            aria-label="Sair da conta"
            title="Sair"
          >
            <LogOut className="size-4" aria-hidden />
          </button>
        </div>
      )}
    </aside>
  );
}
