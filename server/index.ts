/**
 * Servidor de produção (imagem Docker / `npm start`).
 * - API em /api/* (autenticação, dados do usuário e assistente).
 * - Build estático de `dist/` com fallback de SPA para index.html.
 * - GET /healthz para health checks (inclui o banco).
 * Banco: PostgreSQL se DATABASE_URL estiver definido; senão SQLite em SQLITE_PATH.
 */
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { createBackend } from './bootstrap.ts';
import { sendJson } from './http.ts';

const PORT = Number(process.env.PORT) || 3000;
const DIST = resolve(process.env.DIST_DIR || 'dist');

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

async function fileIfExists(path: string) {
  try {
    const s = await stat(path);
    return s.isFile() ? s : null;
  } catch {
    return null;
  }
}

const backend = await createBackend({ ...process.env, PORT: String(PORT) });
if (backend.applied.length) console.log(`[db] migrações aplicadas: ${backend.applied.join(', ')}`);

const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');

  const url = new URL(req.url ?? '/', 'http://localhost');

  if (url.pathname === '/healthz') {
    try {
      await backend.db.query('SELECT 1 AS ok');
      return sendJson(res, 200, { ok: true });
    } catch {
      return sendJson(res, 503, { ok: false });
    }
  }

  if (url.pathname.startsWith('/api/')) return backend.api.handle(req, res);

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
  console.log(`Banco: ${backend.db.dialect === 'postgres' ? 'PostgreSQL' : `SQLite (${backend.config.sqlitePath})`}`);
  console.log(`Assistente: ${process.env.GROQ_API_KEY ? 'IA conectada (Groq)' : 'sem GROQ_API_KEY: o app usará o modo local'}`);
});

const shutdown = () => {
  server.close(() => {
    void backend.close().finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(0), 10_000).unref();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
