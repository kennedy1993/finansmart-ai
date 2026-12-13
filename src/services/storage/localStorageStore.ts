import type { KeyValueStore } from './types';

const PREFIX = 'finansmart:v1:';

/**
 * Valores simples no LocalStorage deste navegador (hoje: só o histórico do chat).
 * Os dados financeiros ficam no servidor, na conta do usuário.
 */
export const localKeyValueStore: KeyValueStore = {
  get<V>(key: string, fallback: V): V {
    try {
      const raw = window.localStorage.getItem(PREFIX + key);
      return raw === null ? fallback : (JSON.parse(raw) as V);
    } catch {
      return fallback;
    }
  },
  set<V>(key: string, value: V) {
    try {
      window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      // Armazenamento cheio ou bloqueado: o histórico do chat simplesmente não persiste.
    }
  },
  remove(key: string) {
    try {
      window.localStorage.removeItem(PREFIX + key);
    } catch {
      // ignorado
    }
  },
};

/** Remove tudo o que o app guardou neste navegador (usado no logout). */
export function clearLocalAppData() {
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith(PREFIX)) window.localStorage.removeItem(key);
    }
  } catch {
    // ignorado
  }
}
