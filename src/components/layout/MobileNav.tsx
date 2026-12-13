import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Ellipsis, LogOut, X } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { NAV_ITEMS } from '@/app/navigation';
import { cn } from '@/utils/cn';

export function MobileNav() {
  const [moreOpen, setMoreOpen] = useState(false);
  const { user, logout } = useAuth();
  const location = useLocation();
  const primary = NAV_ITEMS.filter((i) => i.mobile);
  const secondary = NAV_ITEMS.filter((i) => !i.mobile);
  const secondaryActive = secondary.some((i) => location.pathname.startsWith(i.to));

  useEffect(() => setMoreOpen(false), [location.pathname]);

  return (
    <>
      {moreOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="animate-fade-in absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setMoreOpen(false)} aria-hidden />
          <div
            id="mobile-more"
            className="animate-scale-in absolute inset-x-3 bottom-[76px] rounded-2xl border border-line bg-surface p-2 shadow-2xl shadow-black/60"
          >
            {secondary.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  cn('flex items-center gap-3 rounded-xl px-3 py-3 text-sm', isActive ? 'bg-surface-3 text-ink' : 'text-ink-muted')
                }
              >
                <Icon className="size-[18px]" aria-hidden />
                {label}
              </NavLink>
            ))}
            <div className="mt-1 border-t border-line pt-1">
              {user && <p className="truncate px-3 pt-2 pb-1 text-[11px] text-ink-subtle">{user.email}</p>}
              <button
                type="button"
                onClick={() => void logout()}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm text-ink-muted"
              >
                <LogOut className="size-[18px]" aria-hidden />
                Sair
              </button>
            </div>
          </div>
        </div>
      )}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
        aria-label="Navegação principal"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {primary.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cn('flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium transition', isActive ? 'text-ink' : 'text-ink-subtle')
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={cn(
                      'grid h-7 w-12 place-items-center rounded-full transition',
                      isActive && (to === '/assistente' ? 'bg-gradient-to-r from-accent to-accent-blue text-white' : 'bg-surface-3 text-accent'),
                    )}
                  >
                    <Icon className="size-[18px]" aria-hidden />
                  </span>
                  {label.replace(' IA', '')}
                </>
              )}
            </NavLink>
          ))}
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            aria-expanded={moreOpen}
            aria-controls="mobile-more"
            className={cn('flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium', moreOpen || secondaryActive ? 'text-ink' : 'text-ink-subtle')}
          >
            <span className={cn('grid h-7 w-12 place-items-center rounded-full', (moreOpen || secondaryActive) && 'bg-surface-3 text-accent')}>
              {moreOpen ? <X className="size-[18px]" aria-hidden /> : <Ellipsis className="size-[18px]" aria-hidden />}
            </span>
            Mais
          </button>
        </div>
      </nav>
    </>
  );
}
