import type { ReactNode } from 'react';
import type { ReplyBlock } from '@/services/assistant/types';
import { cn } from '@/utils/cn';

/** Converte **negrito** em <strong>, sem HTML arbitrário (nada de dangerouslySetInnerHTML). */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={i} className="font-semibold text-ink">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    ),
  );
}

type Segment = { kind: 'text'; lines: string[] } | { kind: 'list'; items: string[] };

/** Agrupa linhas consecutivas em blocos de texto ou de lista ("- item"). */
function segment(text: string): Segment[] {
  const out: Segment[] = [];
  for (const para of text.split(/\n{2,}/)) {
    for (const line of para.split('\n')) {
      const isItem = line.startsWith('- ');
      const last = out[out.length - 1];
      if (isItem && last?.kind === 'list') last.items.push(line.slice(2));
      else if (isItem) out.push({ kind: 'list', items: [line.slice(2)] });
      else if (last?.kind === 'text') last.lines.push(line);
      else out.push({ kind: 'text', lines: [line] });
    }
    // Quebra de parágrafo encerra o bloco atual.
    out.push({ kind: 'text', lines: [] });
  }
  return out.filter((s) => (s.kind === 'text' ? s.lines.length > 0 : true));
}

/** Renderiza a marcação mínima das respostas: parágrafos, listas com "- " e negrito. */
export function MessageText({ text }: { text: string }) {
  return (
    <div className="space-y-2.5">
      {segment(text).map((s, i) =>
        s.kind === 'list' ? (
          <ul key={i} className="space-y-1.5">
            {s.items.map((item, j) => (
              <li key={j} className="flex gap-2">
                <span className="mt-[9px] size-1 shrink-0 rounded-full bg-accent" aria-hidden />
                <span>{inline(item)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p key={i}>
            {s.lines.map((l, j) => (
              <span key={j}>
                {j > 0 && <br />}
                {inline(l)}
              </span>
            ))}
          </p>
        ),
      )}
    </div>
  );
}

const TONES = {
  income: 'text-income-text',
  expense: 'text-expense-text',
  accent: 'text-accent',
  neutral: 'text-ink',
};

export function ReplyBlocks({ blocks }: { blocks: ReplyBlock[] }) {
  return (
    <div className="mt-3 space-y-3">
      {blocks.map((b, i) => {
        if (b.kind === 'stats') {
          return (
            <dl key={i} className={cn('grid gap-2', b.items.length >= 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2')}>
              {b.items.map((s) => (
                <div key={s.label} className="rounded-xl border border-line bg-surface/70 px-3 py-2.5">
                  <dt className="text-[11px] text-ink-subtle">{s.label}</dt>
                  <dd className={cn('num mt-0.5 text-sm font-semibold', TONES[s.tone ?? 'neutral'])}>{s.value}</dd>
                  {s.hint && <dd className="text-[11px] text-ink-subtle">{s.hint}</dd>}
                </div>
              ))}
            </dl>
          );
        }
        const max = Math.max(...b.items.map((it) => it.value), 1);
        return (
          <div key={i} className="rounded-xl border border-line bg-surface/70 p-3">
            {b.title && <p className="mb-2.5 text-[11px] font-medium tracking-wide text-ink-subtle uppercase">{b.title}</p>}
            <ul className="space-y-2">
              {b.items.map((it) => (
                <li key={it.label}>
                  <div className="flex justify-between gap-3 text-xs">
                    <span className="truncate text-ink-muted">{it.label}</span>
                    <span className="num shrink-0 text-ink">
                      {it.display}
                      {it.hint && <span className="ml-1.5 text-ink-subtle">{it.hint}</span>}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
                    <div className="h-full rounded-full bg-gradient-to-r from-accent-blue to-accent" style={{ width: `${(it.value / max) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
