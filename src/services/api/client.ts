/** Cliente HTTP da API do FinanSmart (mesma origem, sessão em cookie HttpOnly). */

export class ApiError extends Error {
  readonly status: number;
  readonly fields?: Record<string, string>;
  readonly code?: string;

  constructor(status: number, message: string, fields?: Record<string, string>, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields;
    this.code = code;
  }
}

/** Disparado quando a sessão expira (401) para o app voltar à tela de login. */
export const UNAUTHORIZED_EVENT = 'finansmart:unauthorized';

interface RequestOptions {
  body?: unknown;
  signal?: AbortSignal;
  /** Não dispara o evento de sessão expirada (usado em /auth/me e no login). */
  silent401?: boolean;
}

export async function api<T = unknown>(method: string, path: string, opts: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  // Cabeçalho exigido pelo servidor em requisições que alteram dados (proteção contra CSRF).
  if (method !== 'GET') headers['X-FinanSmart-Request'] = '1';

  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers,
      credentials: 'same-origin',
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: opts.signal ?? AbortSignal.timeout(20_000),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new ApiError(0, 'O servidor demorou para responder. Tente novamente.');
    }
    throw new ApiError(0, 'Sem conexão com o servidor. Verifique sua internet.');
  }

  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => null)) as { error?: string; fields?: Record<string, string>; code?: string } | null;

  if (!res.ok) {
    if (res.status === 401 && !opts.silent401) window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    throw new ApiError(res.status, data?.error ?? 'Erro inesperado. Tente novamente.', data?.fields, data?.code);
  }
  return data as T;
}
