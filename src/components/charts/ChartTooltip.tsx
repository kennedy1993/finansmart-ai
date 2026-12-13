import { formatBRL, formatPercent } from '@/utils/format';

interface Entry {
  name?: string | number;
  value?: number | string | ReadonlyArray<number | string>;
  color?: string;
  dataKey?: string | number | ((obj: unknown) => unknown);
}

interface Props {
  active?: boolean;
  payload?: ReadonlyArray<Entry>;
  label?: string | number;
  valueFormat?: 'currency' | 'percent';
}

export function ChartTooltip({ active, payload, label, valueFormat = 'currency' }: Props) {
  if (!active || !payload?.length) return null;
  const fmt = (v: number) => (valueFormat === 'percent' ? formatPercent(v) : formatBRL(v));
  return (
    <div className="min-w-40 rounded-xl border border-line-strong bg-surface-2/95 px-3 py-2.5 text-xs shadow-xl shadow-black/40 backdrop-blur">
      {label !== undefined && <p className="mb-1.5 font-medium text-ink">{label}</p>}
      <ul className="space-y-1">
        {payload.map((p) => (
          <li key={String(p.dataKey ?? p.name)} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-ink-muted">
              <span className="size-2 rounded-full" style={{ background: p.color }} aria-hidden />
              {p.name}
            </span>
            <span className="num font-medium text-ink">{typeof p.value === 'number' ? fmt(p.value) : '—'}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
