import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Connect, Plugin } from 'vite';
import { type AssistantEnv, handleAssistantRequest, MAX_BODY_BYTES } from './assistantHandler.ts';

function readBody(req: IncomingMessage, limit: number): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

/**
 * Serve POST /api/assistant em `vite dev` e `vite preview`, com o mesmo handler da função serverless.
 * O env é lido no Node (sem prefixo VITE_), então a chave nunca entra no bundle do navegador.
 */
export function assistantApiPlugin(env: AssistantEnv): Plugin {
  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    if (!req.url?.startsWith('/api/assistant')) return next();
    if (req.method !== 'POST') return send(res, 405, { error: 'Método não permitido.' });
    readBody(req, MAX_BODY_BYTES + 10_000)
      .then(async (raw) => {
        let body: unknown;
        try {
          body = JSON.parse(raw);
        } catch {
          return send(res, 400, { error: 'JSON inválido.' });
        }
        const result = await handleAssistantRequest(body, env);
        send(res, result.status, result.body);
      })
      .catch(() => send(res, 413, { error: 'Requisição muito grande.' }));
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
