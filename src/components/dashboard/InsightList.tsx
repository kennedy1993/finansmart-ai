import { Link } from 'react-router-dom';
import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import type { Insight } from '@/lib/insights';
import { cn } from '@/utils/cn';

const STYLE = {
  critical: { icon: CircleAlert, cls: 'text-expense-text', label: 'Crítico' },
  warning: { icon: TriangleAlert, cls: 'text-warning', label: 'Atenção' },
  info: { icon: Info, cls: 'text-accent-blue', label: 'Info' },
  good: { icon: CircleCheck, cls: 'text-income-text', label: 'Positivo' },
};

export function InsightList({ insights, limit = 4 }: { insights: Insight[]; limit?: number }) {
  return (
    <ul className="space-y-2.5">
      {insights.slice(0, limit).map((i) => {
        const s = STYLE[i.level];
        return (
          <li key={i.id} className="flex gap-3 rounded-xl border border-line bg-surface-2/50 p-3">
            <s.icon className={cn('mt-0.5 size-4 shrink-0', s.cls)} aria-hidden />
            <div className="min-w-0 text-sm">
              <p className="font-medium text-ink">
                <span className="sr-only">{s.label}: </span>
                {i.title}
              </p>
              <p className="mt-0.5 text-ink-muted">{i.message}</p>
              {i.ask && (
                <Link
                  to={`/assistente?q=${encodeURIComponent(i.ask)}`}
                  className="mt-1.5 inline-block text-xs font-medium text-accent hover:underline"
                >
                  Perguntar ao assistente →
                </Link>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
