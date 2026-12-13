import type { Plugin } from 'vite';
import type { Backend, Env } from './bootstrap.ts';

/**
 * `npm run dev`: monta a API em /api/* dentro do servidor do Vite.
 * O backend é carregado com ssrLoadModule (resolve o alias `@/`), usando SQLite em `data/`
 * — ou PostgreSQL, se DATABASE_URL estiver definido.
 * As variáveis vêm do .env e ficam no Node: nada sem prefixo VITE_ chega ao navegador.
 */
export function apiDevPlugin(env: Env): Plugin {
  let backend: Promise<Backend> | null = null;

  return {
    name: 'finansmart-api-dev',
    apply: 'serve',
    configureServer(server) {
      const getBackend = () =>
        (backend ??= server
          .ssrLoadModule('/server/bootstrap.ts')
          .then((mod) => (mod as typeof import('./bootstrap.ts')).createBackend(env))
          .then((b) => {
            server.config.logger.info(`  [api] banco: ${b.db.dialect}${b.applied.length ? ` (migrações: ${b.applied.join(', ')})` : ''}`);
            return b;
          })
          .catch((error: unknown) => {
            backend = null;
            throw error;
          }));

      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next();
        getBackend()
          .then((b) => b.api.handle(req, res))
          .catch((error: unknown) => {
            server.config.logger.error(`[api] falha ao iniciar o backend: ${String(error)}`);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Backend indisponível.' }));
          });
      });

      server.httpServer?.once('close', () => {
        void backend?.then((b) => b.close()).catch(() => undefined);
      });
    },
  };
}
