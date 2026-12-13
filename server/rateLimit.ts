/**
 * Limite de requisições em memória (janela fixa).
 * Simples e suficiente para uma instância; com várias réplicas, troque por Redis ou similar.
 */
export function createRateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, { count: number; reset: number }>();

  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) if (entry.reset <= now) hits.delete(key);
  }, Math.min(windowMs, 60_000));
  timer.unref?.();

  return {
    /** Registra uma tentativa. Retorna `false` se o limite foi excedido. */
    hit(key: string): boolean {
      const now = Date.now();
      const entry = hits.get(key);
      if (!entry || entry.reset <= now) {
        hits.set(key, { count: 1, reset: now + windowMs });
        return true;
      }
      entry.count += 1;
      return entry.count <= limit;
    },
    reset(key: string) {
      hits.delete(key);
    },
    stop() {
      clearInterval(timer);
    },
  };
}

export type RateLimiter = ReturnType<typeof createRateLimiter>;
