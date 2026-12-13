import { CATEGORIES } from '@/domain/categories';
import type { CategoryTotal } from '@/lib/finance';
import { formatBRL, formatPercent } from '@/utils/format';

/**
 * Ranking de categorias em barras horizontais (HTML): a categoria é identificada pelo rótulo,
 * não pela cor — legível para qualquer pessoa e sem limite de 8 cores categóricas.
 */
export function CategoryBreakdown({ items, limit = 6 }: { items: CategoryTotal[]; limit?: number }) {
  const shown = items.slice(0, limit);
  const rest = items.slice(limit);
  const rows = rest.length
    ? [
        ...shown,
        {
          category: 'outros' as const,
          total: rest.reduce((a, r) => a + r.total, 0),
          share: rest.reduce((a, r) => a + r.share, 0),
          count: rest.reduce((a, r) => a + r.count, 0),
          isRest: true,
        },
      ]
    : shown;
  const max = Math.max(...rows.map((r) => r.total), 1);

  return (
    <ul className="space-y-3.5">
      {rows.map((r) => {
        const meta = CATEGORIES[r.category];
        const Icon = meta.icon;
        const label = 'isRest' in r ? `Demais categorias (${rest.length})` : meta.label;
        return (
          <li key={label} className="group">
            <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2 text-ink-muted">
                <Icon className="size-3.5 shrink-0 text-ink-subtle" aria-hidden />
                <span className="truncate">{label}</span>
              </span>
              <span className="num shrink-0 text-ink">
                {formatBRL(r.total)} <span className="ml-1 text-xs text-ink-subtle">{formatPercent(r.share)}</span>
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-3" aria-hidden>
              <div
                className="h-full rounded-full bg-gradient-to-r from-accent-blue to-accent transition-[width] duration-700 ease-out group-hover:brightness-125"
                style={{ width: `${(r.total / max) * 100}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
