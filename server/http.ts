import type { IncomingMessage, ServerResponse } from 'node:http';
import { type AssistantEnv, handleAssistantRequest, MAX_BODY_BYTES } from './assistantHandler.ts';

export function readBody(req: IncomingMessage, limit: number): Promise<string> {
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

export function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

/** Trata POST /api/assistant. Usado pelo plugin do Vite (dev/preview) e pelo servidor de produção. */
export async function handleAssistantHttp(req: IncomingMessage, res: ServerResponse, env: AssistantEnv) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Método não permitido.' });
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES + 10_000);
  } catch {
    return sendJson(res, 413, { error: 'Requisição muito grande.' });
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return sendJson(res, 400, { error: 'JSON inválido.' });
  }
  const result = await handleAssistantRequest(body, env);
  sendJson(res, result.status, result.body);
}
