import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State {
  error: Error | null;
}

/** Última linha de defesa: mostra uma tela amigável em vez de uma página em branco. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) console.error(error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center">
        <div className="max-w-sm">
          <h1 className="text-lg font-semibold text-ink">Algo deu errado</h1>
          <p className="mt-2 text-sm text-ink-muted">Um erro inesperado aconteceu. Seus dados continuam salvos na sua conta.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white hover:brightness-110"
          >
            Recarregar o app
          </button>
        </div>
      </div>
    );
  }
}
