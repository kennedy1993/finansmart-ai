/**
 * Servidor de produção (usado na imagem Docker).
 * - Serve o build estático de `dist/` com fallback de SPA para index.html.
 * - Expõe POST /api/assistant (Groq) com limite de requisições por IP.
 * - GET /healthz para health checks.
 *
 * Roda direto com Node (remoção nativa de tipos): `node server/index.ts`.
 */
import { createServer, type IncomingMessage } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { handleAssistantHttp, sendJson } from './http.ts';

const PORT = Number(process.env.PORT) || 3000;
const DIST = resolve(process.env.DIST_DIR || 'dist');
const RATE_LIMIT = Number(process.env.RATE_LIMIT_PER_MIN) || 20;
const TRUST_PROXY = process.env.TRUST_PROXY === 'true';
const env = { GROQ_API_KEY: process.env.GROQ_API_KEY, GROQ_MODEL: process.env.GROQ_MODEL };

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

// --- Limite de requisições (janela fixa de 1 minuto, em memória) ---
const hits = new Map<string, { count: number; reset: number }>();
function clientIp(req: IncomingMessage): string {
  const fwd = req.headers['x-forwarded-for'];
  if (TRUST_PROXY && typeof fwd === 'string') return fwd.split(',')[0]!.trim();
  return req.socket.remoteAddress ?? 'unknown';
}
function rateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || entry.reset <= now) {
    hits.set(ip, { count: 1, reset: now + 60_000 });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT;
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, e] of hits) if (e.reset <= now) hits.delete(ip);
}, 60_000).unref();

async function fileIfExists(path: string) {
  try {
    const s = await stat(path);
    return s.isFile() ? s : null;
  } catch {
    return null;
  }
}

const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');

  const url = new URL(req.url ?? '/', 'http://localhost');

  if (url.pathname === '/healthz') return sendJson(res, 200, { ok: true });

  if (url.pathname === '/api/assistant') {
    if (rateLimited(clientIp(req))) {
      return sendJson(res, 429, { error: 'Muitas perguntas em pouco tempo. Aguarde um minuto.' });
    }
    return handleAssistantHttp(req, res, env).catch(() => sendJson(res, 500, { error: 'Erro interno.' }));
  }
  if (url.pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'Não encontrado.' });

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    return res.end();
  }

  // Arquivo estático (protegido contra path traversal) ou fallback para index.html.
  let pathname: string;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    res.statusCode = 400;
    return res.end();
  }
  let filePath = normalize(join(DIST, pathname));
  if (filePath !== DIST && !filePath.startsWith(DIST + sep)) {
    res.statusCode = 403;
    return res.end();
  }
  let info = await fileIfExists(filePath);
  if (!info) {
    // Arquivos com extensão que não existem → 404; rotas da SPA → index.html.
    if (extname(pathname)) {
      res.statusCode = 404;
      return res.end('Not found');
    }
    filePath = join(DIST, 'index.html');
    info = await fileIfExists(filePath);
    if (!info) {
      res.statusCode = 500;
      return res.end('Build não encontrado. Rode `npm run build`.');
    }
  }

  const isHashedAsset = filePath.startsWith(join(DIST, 'assets') + sep);
  res.setHeader('Content-Type', MIME[extname(filePath).toLowerCase()] ?? 'application/octet-stream');
  res.setHeader('Content-Length', info.size);
  res.setHeader('Cache-Control', isHashedAsset ? 'public, max-age=31536000, immutable' : 'no-cache');
  if (req.method === 'HEAD') return res.end();
  createReadStream(filePath).pipe(res);
});

server.listen(PORT, () => {
  console.log(`FinanSmart AI ouvindo em http://localhost:${PORT}`);
  console.log(`Assistente: ${env.GROQ_API_KEY ? 'IA conectada (Groq)' : 'sem GROQ_API_KEY: o app usará o modo local'}`);
});

const shutdown = () => server.close(() => process.exit(0));
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
