export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="relative grid size-9 place-items-center rounded-xl bg-gradient-to-br from-accent to-accent-blue shadow-lg shadow-accent/30">
        <svg viewBox="0 0 24 24" className="size-5 text-white" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M4 16.5 9 11l3.5 3L20 6.5" />
          <path d="M15 6.5h5v5" />
        </svg>
      </div>
      {!compact && (
        <div className="leading-tight">
          <p className="text-[15px] font-semibold tracking-tight text-ink">
            FinanSmart <span className="bg-gradient-to-r from-accent to-accent-blue bg-clip-text text-transparent">AI</span>
          </p>
          <p className="text-[11px] text-ink-subtle">Inteligência financeira</p>
        </div>
      )}
    </div>
  );
}
