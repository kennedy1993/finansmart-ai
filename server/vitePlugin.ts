import type { Connect, Plugin } from 'vite';
import type { AssistantEnv } from './assistantHandler.ts';
import { handleAssistantHttp } from './http.ts';

/**
 * Serve POST /api/assistant em `vite dev` e `vite preview`, com o mesmo handler do servidor de produção.
 * O env é lido no Node (sem prefixo VITE_), então a chave nunca entra no bundle do navegador.
 */
export function assistantApiPlugin(env: AssistantEnv): Plugin {
  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    if (!req.url?.startsWith('/api/assistant')) return next();
    void handleAssistantHttp(req, res, env);
  };

  return {
    name: 'finansmart-assistant-api',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
