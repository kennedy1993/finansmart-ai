import { Link } from 'react-router-dom';
import { Logo } from '@/components/layout/Logo';
import { legalDraftNotice, type LegalDocument } from '@/legal/documents';

export function LegalDocumentPage({ document }: { document: LegalDocument }) {
  return (
    <main className="min-h-dvh bg-surface px-4 py-6 text-ink sm:px-8 sm:py-10">
      <div className="mx-auto max-w-3xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <Logo />
          <nav className="flex gap-4 text-sm text-ink-muted">
            <Link to="/privacidade" className="hover:text-ink">Privacidade</Link>
            <Link to="/termos" className="hover:text-ink">Termos</Link>
            <Link to="/entrar" className="hover:text-ink">Entrar</Link>
          </nav>
        </header>

        <article className="card p-5 sm:p-8">
          <div role="note" className="mb-6 rounded-xl border border-warning/30 bg-warning/[0.08] px-4 py-3 text-sm text-ink-muted">
            <strong className="font-semibold text-ink">Documento em revisão.</strong> {legalDraftNotice}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{document.title}</h1>
          <p className="mt-2 text-xs text-ink-subtle">
            Versão {document.version} · Atualizado em {document.updatedAt}
          </p>

          <div className="mt-8 space-y-7">
            {document.sections.map((section) => (
              <section key={section.title}>
                <h2 className="text-base font-semibold text-ink">{section.title}</h2>
                <div className="mt-2 space-y-3 text-sm leading-7 text-ink-muted">
                  {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                  {section.bullets && (
                    <ul className="list-disc space-y-2 pl-5">
                      {section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
                    </ul>
                  )}
                </div>
              </section>
            ))}
          </div>
        </article>
      </div>
    </main>
  );
}
