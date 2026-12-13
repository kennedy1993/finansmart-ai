import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createBackend, type Backend } from '../bootstrap.ts';
import { hashPassword, verifyPassword } from '../auth/password.ts';

/**
 * Testes da API contra um banco real.
 * - Sempre: SQLite em memória (isolado, sem dependências externas).
 * - Opcional: PostgreSQL, se TEST_DATABASE_URL estiver definido (usa um schema temporário).
 */
const targets: Array<{ name: string; env: () => Promise<Record<string, string>>; cleanup?: () => Promise<void> }> = [
  { name: 'SQLite (memória)', env: async () => ({ SQLITE_PATH: ':memory:' }) },
];

const pgUrl = process.env.TEST_DATABASE_URL;
if (pgUrl) {
  const schema = `test_${randomBytes(4).toString('hex')}`;
  const withSchema = () => {
    const url = new URL(pgUrl);
    url.searchParams.set('options', `-c search_path=${schema}`);
    return url.toString();
  };
  const admin = async (sql: string) => {
    const pg = (await import('pg')).default;
    const client = new pg.Client({ connectionString: pgUrl });
    await client.connect();
    await client.query(sql);
    await client.end();
  };
  targets.push({
    name: 'PostgreSQL',
    env: async () => {
      await admin(`CREATE SCHEMA ${schema}`);
      return { DATABASE_URL: withSchema() };
    },
    cleanup: () => admin(`DROP SCHEMA ${schema} CASCADE`),
  });
}

class Client {
  cookie = '';
  constructor(private readonly base: string) {}

  async call(method: string, path: string, body?: unknown, opts: { csrf?: boolean } = {}) {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (opts.csrf !== false && method !== 'GET') headers['X-FinanSmart-Request'] = '1';
    if (this.cookie) headers.Cookie = this.cookie;
    const res = await fetch(this.base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      const pair = setCookie.split(';')[0]!;
      this.cookie = pair.endsWith('=') ? '' : pair;
    }
    const text = await res.text();
    return { status: res.status, setCookie, data: (text ? JSON.parse(text) : null) as Record<string, any> };
  }
}

const tx = (over: Record<string, unknown> = {}) => ({
  description: 'Mercado',
  amount: 45.9,
  type: 'expense',
  category: 'alimentacao',
  date: '2026-12-10',
  paymentMethod: 'debito',
  ...over,
});

describe('hash de senha', () => {
  it('não guarda a senha e valida corretamente', async () => {
    const hash = await hashPassword('senha-super-secreta');
    expect(hash).not.toContain('senha-super-secreta');
    expect(hash.startsWith('scrypt$')).toBe(true);
    expect(await verifyPassword('senha-super-secreta', hash)).toBe(true);
    expect(await verifyPassword('outra-senha', hash)).toBe(false);
    expect(await hashPassword('senha-super-secreta')).not.toBe(hash); // salt aleatório
  });
});

describe.each(targets)('API com $name', (target) => {
  let backend: Backend;
  let server: Server;
  let base = '';
  const client = () => new Client(base);

  beforeAll(async () => {
    backend = await createBackend({
      ...(await target.env()),
      RATE_LIMIT_PER_MIN: '1000',
      REGISTER_RATE_LIMIT_PER_HOUR: '1000',
    });
    server = createServer((req, res) => void backend.api.handle(req, res));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    await backend.close();
    await target.cleanup?.();
  });

  async function newUser(email = `u${randomBytes(4).toString('hex')}@teste.com`) {
    const c = client();
    const r = await c.call('POST', '/api/auth/register', { name: 'Ana Souza', email, password: 'senha-segura-1' });
    expect(r.status).toBe(201);
    return { c, email, user: r.data.user };
  }

  it('aplica as migrações e responde ao health check', async () => {
    const r = await client().call('GET', '/api/health');
    expect(r.status).toBe(200);
    expect(r.data.database).toBe(target.name.startsWith('SQLite') ? 'sqlite' : 'postgres');
  });

  it('cadastra, mantém a sessão em cookie seguro e devolve o usuário', async () => {
    const c = client();
    const r = await c.call('POST', '/api/auth/register', { name: 'Ana', email: '  ANA@Teste.com ', password: 'senha-segura-1' });
    expect(r.status).toBe(201);
    expect(r.data.user.email).toBe('ana@teste.com');
    expect(r.data.user).not.toHaveProperty('password_hash');
    expect(r.setCookie).toMatch(/HttpOnly/);
    expect(r.setCookie).toMatch(/SameSite=Lax/);
    const me = await c.call('GET', '/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.data.user.name).toBe('Ana');
  });

  it('bloqueia e-mail duplicado e senha fraca', async () => {
    const { email } = await newUser();
    const dup = await client().call('POST', '/api/auth/register', { name: 'Outro', email, password: 'senha-segura-2' });
    expect(dup.status).toBe(409);
    const weak = await client().call('POST', '/api/auth/register', { name: 'Bia', email: 'bia@teste.com', password: '123' });
    expect(weak.status).toBe(400);
    expect(weak.data.fields.password).toMatch(/8 caracteres/);
  });

  it('login: mensagem genérica para senha errada e e-mail inexistente', async () => {
    const { email } = await newUser();
    const wrong = await client().call('POST', '/api/auth/login', { email, password: 'errada-123' });
    const missing = await client().call('POST', '/api/auth/login', { email: 'nao@existe.com', password: 'errada-123' });
    expect(wrong.status).toBe(401);
    expect(missing.status).toBe(401);
    expect(wrong.data.error).toBe(missing.data.error);
    const ok = await client().call('POST', '/api/auth/login', { email, password: 'senha-segura-1' });
    expect(ok.status).toBe(200);
  });

  it('exige login para acessar dados', async () => {
    expect((await client().call('GET', '/api/transactions')).status).toBe(401);
    expect((await client().call('POST', '/api/assistant', { message: 'oi', snapshot: {} })).status).toBe(401);
  });

  it('bloqueia requisições sem o cabeçalho anti-CSRF', async () => {
    const { c } = await newUser();
    const r = await c.call('POST', '/api/transactions', tx(), { csrf: false });
    expect(r.status).toBe(403);
  });

  it('CRUD de transações com valores exatos em centavos', async () => {
    const { c } = await newUser();
    const created = await c.call('POST', '/api/transactions', tx({ amount: 0.1 + 0.2, notes: 'feira' }));
    expect(created.status).toBe(201);
    expect(created.data.item.amount).toBe(0.3);
    expect(created.data.item.notes).toBe('feira');
    const id = created.data.item.id;

    const updated = await c.call('PUT', `/api/transactions/${id}`, tx({ amount: 1250.5, description: 'Aluguel', category: 'moradia' }));
    expect(updated.status).toBe(200);
    expect(updated.data.item).toMatchObject({ amount: 1250.5, description: 'Aluguel', category: 'moradia' });
    expect(updated.data.item.notes).toBeUndefined();

    const list = await c.call('GET', '/api/transactions');
    expect(list.data.items).toHaveLength(1);

    expect((await c.call('DELETE', `/api/transactions/${id}`)).status).toBe(204);
    expect((await c.call('DELETE', `/api/transactions/${id}`)).status).toBe(404);
  });

  it('valida os dados no servidor', async () => {
    const { c } = await newUser();
    expect((await c.call('POST', '/api/transactions', tx({ amount: -10 }))).status).toBe(400);
    expect((await c.call('POST', '/api/transactions', tx({ date: '2026-02-31' }))).status).toBe(400);
    expect((await c.call('POST', '/api/transactions', tx({ category: 'inexistente' }))).status).toBe(400);
    const card = await c.call('POST', '/api/cards', {
      name: 'Nubank', brand: 'mastercard', theme: 'violet', limit: 1000, usedLimit: 1500, closingDay: 5, dueDay: 12,
    });
    expect(card.status).toBe(400);
    expect(card.data.fields.usedLimit).toMatch(/maior que o limite total/);
  });

  it('isola os dados entre usuários', async () => {
    const a = await newUser();
    const b = await newUser();
    const created = await a.c.call('POST', '/api/goals', { name: 'Viagem', targetAmount: 5000, currentAmount: 100 });
    const id = created.data.item.id;
    expect((await b.c.call('GET', '/api/goals')).data.items).toHaveLength(0);
    expect((await b.c.call('PUT', `/api/goals/${id}`, { name: 'Hack', targetAmount: 1, currentAmount: 0 })).status).toBe(404);
    expect((await b.c.call('DELETE', `/api/goals/${id}`)).status).toBe(404);
    expect((await a.c.call('GET', '/api/goals')).data.items[0].name).toBe('Viagem');
  });

  it('insere em lote e remove só os dados de demonstração', async () => {
    const { c } = await newUser();
    const bulk = await c.call('POST', '/api/transactions/bulk', {
      items: [tx({ isDemo: true }), tx({ isDemo: true, description: 'Uber' }), tx({ description: 'Real' })],
    });
    expect(bulk.status).toBe(201);
    expect(bulk.data.items).toHaveLength(3);
    const removed = await c.call('DELETE', '/api/transactions/demo');
    expect(removed.data.removed).toBe(2);
    const list = await c.call('GET', '/api/transactions');
    expect(list.data.items.map((t: { description: string }) => t.description)).toEqual(['Real']);
  });

  it('lote inválido não grava nada (transação atômica)', async () => {
    const { c } = await newUser();
    const r = await c.call('POST', '/api/transactions/bulk', { items: [tx(), tx({ amount: 0 })] });
    expect(r.status).toBe(400);
    expect((await c.call('GET', '/api/transactions')).data.items).toHaveLength(0);
  });

  it('atualiza o nome e encerra a sessão no logout', async () => {
    const { c } = await newUser();
    const r = await c.call('PATCH', '/api/auth/me', { name: 'Ana Paula' });
    expect(r.data.user.name).toBe('Ana Paula');
    const saved = c.cookie;
    expect((await c.call('POST', '/api/auth/logout')).status).toBe(204);
    expect((await c.call('GET', '/api/auth/me')).status).toBe(401);
    // O token antigo também deixa de valer no servidor.
    c.cookie = saved;
    expect((await c.call('GET', '/api/auth/me')).status).toBe(401);
  });

  it('exclui a conta e todos os dados (LGPD)', async () => {
    const { c, email } = await newUser();
    await c.call('POST', '/api/transactions', tx());
    expect((await c.call('DELETE', '/api/auth/me', { password: 'errada-123' })).status).toBe(401);
    expect((await c.call('DELETE', '/api/auth/me', { password: 'senha-segura-1' })).status).toBe(204);
    const rows = await backend.db.query('SELECT id FROM users WHERE email = ?', [email]);
    expect(rows).toHaveLength(0);
    const orphan = await backend.db.query<{ n: unknown }>(
      'SELECT COUNT(*) AS n FROM transactions WHERE user_id NOT IN (SELECT id FROM users)',
    );
    expect(Number(orphan[0]!.n)).toBe(0);
  });

  it('assistente: autenticado e sem chave configurada responde 503', async () => {
    const { c } = await newUser();
    const r = await c.call('POST', '/api/assistant', { message: 'Quanto gastei?', history: [], snapshot: {} });
    expect(r.status).toBe(503);
  });

  it('aplica as cotas mensais Free e Pro no servidor', async () => {
    const { c, user } = await newUser();
    const initial = await c.call('GET', '/api/assistant/usage');
    expect(initial.data).toMatchObject({ plan: 'free', used: 0, limit: 4, remaining: 4 });

    backend.config.api.groq.GROQ_API_KEY = 'test-key';
    const realFetch = globalThis.fetch;
    vi.stubGlobal(
      'fetch',
      async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) =>
        String(input).startsWith('https://api.groq.com/')
          ? new Response(JSON.stringify({ choices: [{ message: { content: 'Resposta de teste.' } }] }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            })
          : realFetch(input, init),
    );

    try {
      for (let i = 0; i < 4; i++) {
        expect((await c.call('POST', '/api/assistant', { message: 'Quanto gastei?', history: [], snapshot: {} })).status).toBe(200);
      }
      const exhausted = await c.call('POST', '/api/assistant', { message: 'Mais uma?', history: [], snapshot: {} });
      expect(exhausted.status).toBe(429);
      expect(exhausted.data.code).toBe('AI_MONTHLY_QUOTA');

      await backend.db.run('UPDATE users SET plan = ? WHERE id = ?', ['pro', user.id]);
      for (let i = 4; i < 20; i++) {
        expect((await c.call('POST', '/api/assistant', { message: 'Pergunta Pro?', history: [], snapshot: {} })).status).toBe(200);
      }
      const proUsage = await c.call('GET', '/api/assistant/usage');
      expect(proUsage.data).toMatchObject({ plan: 'pro', used: 20, limit: 20, remaining: 0 });
      expect(
        (await c.call('POST', '/api/assistant', { message: 'Cota excedida?', history: [], snapshot: {} })).data.code,
      ).toBe('AI_MONTHLY_QUOTA');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('limita tentativas de login por e-mail', async () => {
    const { email } = await newUser();
    let last = 0;
    for (let i = 0; i < 11; i++) last = (await client().call('POST', '/api/auth/login', { email, password: 'errada-123' })).status;
    expect(last).toBe(429);
  });
});
