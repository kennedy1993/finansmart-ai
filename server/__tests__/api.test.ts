import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createHmac, randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBackend, type Backend } from '../bootstrap.ts';
import { hashPassword, verifyPassword } from '../auth/password.ts';
import { hashAuthToken } from '../auth/tokens.ts';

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

  async call(method: string, path: string, body?: unknown, opts: { csrf?: boolean; headers?: Record<string, string> } = {}) {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (opts.csrf !== false && method !== 'GET') headers['X-FinanSmart-Request'] = '1';
    Object.assign(headers, opts.headers);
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
  const sentEmails: Array<{ to: string[]; subject: string; text: string }> = [];
  const mercadoPagoSubscriptions = new Map<
    string,
    { id: string; status: string; external_reference: string; init_point: string; next_payment_date: string | null }
  >();
  const mercadoPagoRequests: Array<{ method: string; url: string; body: Record<string, any> | null }> = [];
  let nextMercadoPagoId = 0;
  let authorizedPaymentSubscriptionId = '';
  const client = () => new Client(base);

  beforeAll(async () => {
    const realFetch = globalThis.fetch;
    vi.stubGlobal(
      'fetch',
      async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        if (url === 'https://api.mercadopago.com/preapproval' && method === 'POST') {
          const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, any>;
          mercadoPagoRequests.push({ method, url, body });
          const id = `mp-sub-${++nextMercadoPagoId}`;
          const subscription = {
            id,
            status: 'pending',
            external_reference: String(body.external_reference),
            init_point: `https://www.mercadopago.com.br/subscriptions/checkout?preapproval_id=${id}`,
            next_payment_date: null,
          };
          mercadoPagoSubscriptions.set(id, subscription);
          return new Response(JSON.stringify(subscription), { status: 201, headers: { 'Content-Type': 'application/json' } });
        }
        const subscriptionMatch = url.match(/^https:\/\/api\.mercadopago\.com\/preapproval\/([^/?]+)$/);
        if (subscriptionMatch) {
          const id = decodeURIComponent(subscriptionMatch[1]!);
          const subscription = mercadoPagoSubscriptions.get(id);
          mercadoPagoRequests.push({
            method,
            url,
            body: init?.body ? (JSON.parse(String(init.body)) as Record<string, any>) : null,
          });
          if (!subscription) return new Response('{}', { status: 404 });
          if (method === 'PUT') subscription.status = 'cancelled';
          return new Response(JSON.stringify(subscription), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        const authorizedPaymentMatch = url.match(/^https:\/\/api\.mercadopago\.com\/authorized_payments\/([^/?]+)$/);
        if (authorizedPaymentMatch) {
          return new Response(JSON.stringify({ preapproval_id: authorizedPaymentSubscriptionId, payment: { status: 'approved' } }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url === 'https://api.brevo.com/v3/smtp/email') {
          const message = JSON.parse(String(init?.body ?? '{}')) as {
            to: Array<{ email: string }>;
            subject: string;
            textContent: string;
          };
          sentEmails.push({
            to: message.to.map(({ email }) => email),
            subject: message.subject,
            text: message.textContent,
          });
          return new Response(JSON.stringify({ messageId: `test-${sentEmails.length}` }), { status: 201 });
        }
        if (url === 'https://api.groq.com/openai/v1/chat/completions') {
          return new Response(JSON.stringify({ choices: [{ message: { content: 'Resposta de teste.' } }] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return realFetch(input, init);
      },
    );
    backend = await createBackend({
      ...(await target.env()),
      BREVO_API_KEY: 'test-key',
      EMAIL_FROM: 'FinanSmart AI <no-reply@example.com>',
      MERCADOPAGO_ACCESS_TOKEN: 'test-mp-token',
      MERCADOPAGO_WEBHOOK_SECRET: 'test-mp-secret',
      APP_BASE_URL: 'https://finansmart.test',
      RATE_LIMIT_PER_MIN: '1000',
      REGISTER_RATE_LIMIT_PER_HOUR: '1000',
    });
    server = createServer((req, res) => void backend.api.handle(req, res));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  beforeEach(() => {
    sentEmails.length = 0;
    mercadoPagoSubscriptions.clear();
    mercadoPagoRequests.length = 0;
    authorizedPaymentSubscriptionId = '';
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    await backend.close();
    await target.cleanup?.();
    vi.unstubAllGlobals();
  });

  async function newUser(email = `u${randomBytes(4).toString('hex')}@teste.com`) {
    const c = client();
    const r = await c.call('POST', '/api/auth/register', {
      name: 'Ana Souza',
      email,
      password: 'senha-segura-1',
      acceptTerms: true,
    });
    expect(r.status).toBe(201);
    const message = sentEmails.findLast((mail) => mail.to.includes(email) && mail.subject.includes('Confirme'));
    expect(message).toBeDefined();
    const token = message!.text.match(/#([A-Za-z0-9_-]{43})/)?.[1];
    expect(token).toBeDefined();
    expect((await c.call('POST', '/api/auth/verify-email', { token })).status).toBe(200);
    const login = await c.call('POST', '/api/auth/login', { email, password: 'senha-segura-1' });
    expect(login.status).toBe(200);
    return { c, email, user: login.data.user };
  }

  it('aplica as migrações e responde ao health check', async () => {
    const r = await client().call('GET', '/api/health');
    expect(r.status).toBe(200);
    expect(r.data.database).toBe(target.name.startsWith('SQLite') ? 'sqlite' : 'postgres');
  });

  it('exige confirmação de e-mail, registra o aceite legal e depois cria sessão segura', async () => {
    const c = client();
    const r = await c.call('POST', '/api/auth/register', {
      name: 'Ana',
      email: '  ANA@Teste.com ',
      password: 'senha-segura-1',
      acceptTerms: true,
    });
    expect(r.status).toBe(201);
    expect(r.data).toMatchObject({ verificationRequired: true, email: 'ana@teste.com' });
    expect(r.setCookie).toBeNull();
    expect((await c.call('POST', '/api/auth/login', { email: 'ana@teste.com', password: 'senha-segura-1' })).data.code).toBe(
      'EMAIL_NOT_VERIFIED',
    );
    const account = await backend.db.query<{ id: string; email_verified: boolean }>(
      'SELECT id, email_verified FROM users WHERE email = ?',
      ['ana@teste.com'],
    );
    expect(Number(account[0]?.email_verified)).toBe(0);
    const consent = await backend.db.query<{ terms_version: string; privacy_version: string }>(
      'SELECT terms_version, privacy_version FROM legal_acceptances WHERE user_id = ?',
      [account[0]!.id],
    );
    expect(consent).toHaveLength(1);
    expect(consent[0]?.terms_version).toBeTruthy();
    expect(consent[0]?.privacy_version).toBeTruthy();
    const email = sentEmails.find((mail) => mail.to.includes('ana@teste.com') && mail.subject.includes('Confirme'));
    const token = email?.text.match(/#([A-Za-z0-9_-]{43})/)?.[1];
    expect(token).toBeDefined();
    const storedToken = await backend.db.query<{ token_hash: string }>(
      "SELECT token_hash FROM auth_tokens WHERE user_id = ? AND purpose = 'verify_email'",
      [account[0]!.id],
    );
    expect(storedToken[0]?.token_hash).toBe(hashAuthToken(token!));
    expect((await c.call('POST', '/api/auth/verify-email', { token })).status).toBe(200);
    expect((await c.call('POST', '/api/auth/verify-email', { token })).status).toBe(400);
    const login = await c.call('POST', '/api/auth/login', { email: 'ana@teste.com', password: 'senha-segura-1' });
    expect(login.status).toBe(200);
    expect(login.setCookie).toMatch(/HttpOnly/);
    expect(login.setCookie).toMatch(/SameSite=Lax/);
    const me = await c.call('GET', '/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.data.user.name).toBe('Ana');
  });

  it('reenvia confirmação sem revelar se o e-mail está cadastrado', async () => {
    const email = `pendente-${randomBytes(4).toString('hex')}@teste.com`;
    const registration = await client().call('POST', '/api/auth/register', {
      name: 'Bia',
      email,
      password: 'senha-segura-1',
      acceptTerms: true,
    });
    expect(registration.status).toBe(201);
    const oldToken = sentEmails[0]!.text.match(/#([A-Za-z0-9_-]{43})/)?.[1];

    const actual = await client().call('POST', '/api/auth/resend-verification', { email });
    const missing = await client().call('POST', '/api/auth/resend-verification', { email: 'ausente@teste.com' });
    expect(actual.status).toBe(202);
    expect(actual.data.message).toBe(missing.data.message);
    const newMessage = sentEmails.findLast((mail) => mail.to.includes(email) && mail.subject.includes('Confirme'));
    const newToken = newMessage?.text.match(/#([A-Za-z0-9_-]{43})/)?.[1];
    expect(newToken).toBeDefined();
    expect((await client().call('POST', '/api/auth/verify-email', { token: oldToken })).status).toBe(400);
    expect((await client().call('POST', '/api/auth/verify-email', { token: newToken })).status).toBe(200);
  });

  it('não cria contas quando o serviço de e-mail não está configurado', async () => {
    const previousKey = backend.config.api.email.apiKey;
    const previousFrom = backend.config.api.email.from;
    backend.config.api.email.apiKey = undefined;
    backend.config.api.email.from = undefined;
    const email = `sem-email-${randomBytes(4).toString('hex')}@teste.com`;
    try {
      const response = await client().call('POST', '/api/auth/register', {
        name: 'Caio',
        email,
        password: 'senha-segura-1',
        acceptTerms: true,
      });
      expect(response.status).toBe(503);
      expect(response.data.code).toBe('EMAIL_NOT_CONFIGURED');
      expect(await backend.db.query('SELECT id FROM users WHERE email = ?', [email])).toHaveLength(0);
    } finally {
      backend.config.api.email.apiKey = previousKey;
      backend.config.api.email.from = previousFrom;
    }
  });

  it('bloqueia e-mail duplicado e senha fraca', async () => {
    const { email } = await newUser();
    const dup = await client().call('POST', '/api/auth/register', {
      name: 'Outro',
      email,
      password: 'senha-segura-2',
      acceptTerms: true,
    });
    expect(dup.status).toBe(409);
    const weak = await client().call('POST', '/api/auth/register', {
      name: 'Bia',
      email: 'bia@teste.com',
      password: '123',
      acceptTerms: true,
    });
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
    expect((await c.call('POST', '/api/assistant', { message: 'Cota excedida?', history: [], snapshot: {} })).data.code).toBe(
      'AI_MONTHLY_QUOTA',
    );
  });

  it('cria checkout Mercado Pago mensal por R$ 25 e não aceita preço do navegador', async () => {
    expect((await client().call('POST', '/api/billing/checkout', {})).status).toBe(401);
    const { c, user } = await newUser();
    const response = await c.call('POST', '/api/billing/checkout', { monthlyPriceCents: 1 });
    expect(response.status).toBe(201);
    expect(response.data.checkoutUrl).toContain('https://www.mercadopago.com.br/');
    const retry = await c.call('POST', '/api/billing/checkout', { monthlyPriceCents: 1 });
    expect(retry).toMatchObject({ status: 200, data: { checkoutUrl: response.data.checkoutUrl } });
    expect(mercadoPagoRequests.filter((request) => request.url === 'https://api.mercadopago.com/preapproval')).toHaveLength(1);

    const creation = mercadoPagoRequests.find((request) => request.url === 'https://api.mercadopago.com/preapproval');
    expect(creation?.body).toMatchObject({
      external_reference: user.id,
      payer_email: user.email,
      status: 'pending',
      auto_recurring: {
        frequency: 1,
        frequency_type: 'months',
        transaction_amount: 25,
        currency_id: 'BRL',
      },
      notification_url: 'https://finansmart.test/api/webhooks/mercadopago',
    });
    expect((await c.call('GET', '/api/billing/status')).data).toMatchObject({
      plan: 'free',
      monthlyPriceCents: 2500,
      subscription: { status: 'pending' },
      configured: true,
    });
  });

  it('mantém a cobrança desativada quando faltam credenciais de produção', async () => {
    const { c } = await newUser();
    const accessToken = backend.config.api.mercadoPago.accessToken;
    const webhookSecret = backend.config.api.mercadoPago.webhookSecret;
    backend.config.api.mercadoPago.accessToken = undefined;
    backend.config.api.mercadoPago.webhookSecret = undefined;
    try {
      expect((await c.call('GET', '/api/billing/status')).data.configured).toBe(false);
      expect((await c.call('POST', '/api/billing/checkout', {})).status).toBe(503);
    } finally {
      backend.config.api.mercadoPago.accessToken = accessToken;
      backend.config.api.mercadoPago.webhookSecret = webhookSecret;
    }
    expect(mercadoPagoRequests).toHaveLength(0);
  });

  it('só ativa Pro após webhook assinado e preserva o período pago após cancelamento', async () => {
    const { c, user } = await newUser();
    const checkout = await c.call('POST', '/api/billing/checkout', {});
    expect(checkout.status).toBe(201);
    const id = [...mercadoPagoSubscriptions.keys()][0]!;
    const nextPaymentAt = new Date(Date.now() + 30 * 24 * 60 * 60_000).toISOString();
    mercadoPagoSubscriptions.set(id, {
      ...mercadoPagoSubscriptions.get(id)!,
      status: 'authorized',
      next_payment_date: nextPaymentAt,
    });

    const requestId = 'test-request-id';
    const timestamp = '1700000000';
    const message = `id:${id.toLowerCase()};request-id:${requestId};ts:${timestamp};`;
    const signature = createHmac('sha256', 'test-mp-secret').update(message).digest('hex');
    const webhookPath = `/api/webhooks/mercadopago?data.id=${id}&type=subscription_preapproval`;
    const headers = { 'x-signature': `ts=${timestamp},v1=${signature}`, 'x-request-id': requestId };

    const invalid = await c.call('POST', webhookPath, { type: 'subscription_preapproval', data: { id } }, {
      csrf: false,
      headers: { ...headers, 'x-signature': `ts=${timestamp},v1=${'0'.repeat(64)}` },
    });
    expect(invalid.status).toBe(401);
    expect((await c.call('GET', '/api/billing/status')).data.plan).toBe('free');

    const activated = await c.call('POST', webhookPath, { type: 'subscription_preapproval', data: { id } }, {
      csrf: false,
      headers,
    });
    expect(activated.status).toBe(200);
    expect((await c.call('GET', '/api/billing/status')).data).toMatchObject({
      plan: 'free',
      subscription: { status: 'authorized', currentPeriodEnd: null },
    });

    authorizedPaymentSubscriptionId = id;
    const paymentRequestId = 'payment-request-id';
    const paymentTimestamp = '1700000002';
    const paymentManifest = `id:mp-payment-1;request-id:${paymentRequestId};ts:${paymentTimestamp};`;
    const paymentSignature = createHmac('sha256', 'test-mp-secret').update(paymentManifest).digest('hex');
    const paymentActivated = await c.call(
      'POST',
      '/api/webhooks/mercadopago?data.id=mp-payment-1&type=subscription_authorized_payment',
      { type: 'subscription_authorized_payment', data: { id: 'mp-payment-1' } },
      {
        csrf: false,
        headers: {
          'x-signature': `ts=${paymentTimestamp},v1=${paymentSignature}`,
          'x-request-id': paymentRequestId,
        },
      },
    );
    expect(paymentActivated.status).toBe(200);
    expect((await c.call('GET', '/api/billing/status')).data).toMatchObject({
      plan: 'pro',
      subscription: { status: 'authorized', currentPeriodEnd: nextPaymentAt },
    });
    expect((await c.call('GET', '/api/assistant/usage')).data).toMatchObject({ plan: 'pro', limit: 20 });
    expect((await c.call('POST', '/api/billing/checkout', {})).status).toBe(409);

    const cancelled = await c.call('POST', '/api/billing/cancel', {});
    expect(cancelled.status).toBe(200);
    expect(cancelled.data).toMatchObject({ status: 'cancelled', plan: 'pro', currentPeriodEnd: nextPaymentAt });
    expect((await c.call('GET', '/api/billing/status')).data.plan).toBe('pro');

    const stored = await backend.db.query<{ status: string; current_period_end: string }>(
      'SELECT status, current_period_end FROM billing_subscriptions WHERE user_id = ?',
      [user.id],
    );
    expect(stored[0]).toMatchObject({ status: 'cancelled', current_period_end: nextPaymentAt });
  });

  it('cancela a assinatura recorrente antes de excluir a conta', async () => {
    const { c, user } = await newUser();
    expect((await c.call('POST', '/api/billing/checkout', {})).status).toBe(201);
    const id = [...mercadoPagoSubscriptions.keys()][0]!;
    const remote = mercadoPagoSubscriptions.get(id)!;
    remote.status = 'authorized';
    remote.next_payment_date = new Date(Date.now() + 30 * 24 * 60 * 60_000).toISOString();

    const requestId = 'delete-account-request';
    const timestamp = '1700000001';
    const manifest = `id:${id.toLowerCase()};request-id:${requestId};ts:${timestamp};`;
    const signature = createHmac('sha256', 'test-mp-secret').update(manifest).digest('hex');
    const activated = await c.call(
      'POST',
      `/api/webhooks/mercadopago?data.id=${id}&type=subscription_preapproval`,
      { type: 'subscription_preapproval', data: { id } },
      { csrf: false, headers: { 'x-signature': `ts=${timestamp},v1=${signature}`, 'x-request-id': requestId } },
    );
    expect(activated.status).toBe(200);

    const deleted = await c.call('DELETE', '/api/auth/me', { password: 'senha-segura-1' });
    expect(deleted.status).toBe(204);
    expect(mercadoPagoSubscriptions.get(id)?.status).toBe('cancelled');
    expect(await backend.db.query('SELECT id FROM users WHERE id = ?', [user.id])).toHaveLength(0);
    expect(await backend.db.query('SELECT user_id FROM billing_subscriptions WHERE user_id = ?', [user.id])).toHaveLength(0);
  });

  it('envia recuperação, troca a senha, encerra sessões e consome o token uma vez', async () => {
    const { c, email } = await newUser();
    const oldCookie = c.cookie;
    const requested = await client().call('POST', '/api/auth/password-reset/request', { email });
    const unknown = await client().call('POST', '/api/auth/password-reset/request', { email: 'nao-existe@teste.com' });
    expect(requested.status).toBe(202);
    expect(unknown.status).toBe(202);
    expect(requested.data.message).toBe(unknown.data.message);

    const message = sentEmails.findLast((mail) => mail.to.includes(email) && mail.subject.includes('Redefina'));
    const token = message?.text.match(/#([A-Za-z0-9_-]{43})/)?.[1];
    expect(token).toBeDefined();
    expect((await client().call('POST', '/api/auth/password-reset', { token, password: 'senha-nova-segura' })).status).toBe(204);
    c.cookie = oldCookie;
    expect((await c.call('GET', '/api/auth/me')).status).toBe(401);
    expect((await client().call('POST', '/api/auth/login', { email, password: 'senha-segura-1' })).status).toBe(401);
    expect((await client().call('POST', '/api/auth/login', { email, password: 'senha-nova-segura' })).status).toBe(200);
    expect((await client().call('POST', '/api/auth/password-reset', { token, password: 'outra-senha-segura' })).status).toBe(400);
  });

  it('recusa um link de recuperação expirado', async () => {
    const { email } = await newUser();
    await client().call('POST', '/api/auth/password-reset/request', { email });
    const message = sentEmails.find((mail) => mail.to.includes(email) && mail.subject.includes('Redefina'));
    const token = message?.text.match(/#([A-Za-z0-9_-]{43})/)?.[1];
    expect(token).toBeDefined();
    await backend.db.run('UPDATE auth_tokens SET expires_at = ? WHERE token_hash = ?', [
      '2000-01-01T00:00:00.000Z',
      hashAuthToken(token!),
    ]);
    const response = await client().call('POST', '/api/auth/password-reset', { token, password: 'senha-nova-segura' });
    expect(response.status).toBe(400);
    expect(response.data.code).toBe('AUTH_TOKEN_INVALID');
  });

  it('limita tentativas de login por e-mail', async () => {
    const { email } = await newUser();
    let last = 0;
    for (let i = 0; i < 11; i++) last = (await client().call('POST', '/api/auth/login', { email, password: 'errada-123' })).status;
    expect(last).toBe(429);
  });
});
