import { createHmac, timingSafeEqual } from 'node:crypto';

export const PRO_MONTHLY_PRICE_CENTS = 2500;

export interface MercadoPagoConfig {
  accessToken?: string;
  webhookSecret?: string;
  appBaseUrl: string;
}

export interface MercadoPagoSubscription {
  id: string;
  status: string;
  externalReference: string | null;
  initPoint: string | null;
  nextPaymentAt: string | null;
}

export class MercadoPagoError extends Error {
  constructor(
    message: string,
    readonly status = 502,
  ) {
    super(message);
    this.name = 'MercadoPagoError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validDate(value: unknown): string | null {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return null;
  return new Date(value).toISOString();
}

function validCheckoutUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const isMercadoPago =
      host === 'mercadopago.com' ||
      host.endsWith('.mercadopago.com') ||
      host === 'mercadopago.com.br' ||
      host.endsWith('.mercadopago.com.br');
    return url.protocol === 'https:' && isMercadoPago ? url.toString() : null;
  } catch {
    return null;
  }
}

function parseSubscription(value: unknown): MercadoPagoSubscription {
  if (!isRecord(value)) throw new MercadoPagoError('Resposta inválida do Mercado Pago.');
  const id = typeof value.id === 'string' ? value.id : typeof value.id === 'number' ? String(value.id) : '';
  if (!id || typeof value.status !== 'string') throw new MercadoPagoError('Resposta inválida do Mercado Pago.');

  const externalReference =
    typeof value.external_reference === 'string'
      ? value.external_reference
      : typeof value.external_reference === 'number'
        ? String(value.external_reference)
        : null;
  const initPoint = validCheckoutUrl(value.init_point);
  const recurring = isRecord(value.auto_recurring) ? value.auto_recurring : null;
  const nextPaymentAt = validDate(value.next_payment_date) ?? (recurring ? validDate(recurring.next_payment_date) : null);
  return { id, status: value.status, externalReference, initPoint, nextPaymentAt };
}

function accessToken(config: MercadoPagoConfig): string {
  const token = config.accessToken?.trim();
  if (!token) throw new MercadoPagoError('A cobrança ainda não está configurada.', 503);
  return token;
}

async function requestMercadoPago(config: MercadoPagoConfig, path: string, method: string, body?: unknown): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`https://api.mercadopago.com${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken(config)}`,
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new MercadoPagoError('O Mercado Pago demorou para responder.');
    }
    if (error instanceof TypeError) throw new MercadoPagoError('Não foi possível conectar ao Mercado Pago.');
    throw error;
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) throw new MercadoPagoError('O Mercado Pago recusou a operação.', response.status);
  return payload;
}

export async function createMercadoPagoSubscription(
  config: MercadoPagoConfig,
  user: { id: string; email: string },
): Promise<MercadoPagoSubscription> {
  const subscription = parseSubscription(
    await requestMercadoPago(config, '/preapproval', 'POST', {
      reason: 'FinanSmart AI Pro - plano mensal',
      external_reference: user.id,
      payer_email: user.email,
      auto_recurring: {
        frequency: 1,
        frequency_type: 'months',
        transaction_amount: PRO_MONTHLY_PRICE_CENTS / 100,
        currency_id: 'BRL',
      },
      back_url: `${config.appBaseUrl}/configuracoes?billing=return`,
      notification_url: `${config.appBaseUrl}/api/webhooks/mercadopago`,
      status: 'pending',
    }),
  );
  if (!subscription.initPoint) throw new MercadoPagoError('O Mercado Pago não retornou o link de pagamento.');
  return subscription;
}

export async function getMercadoPagoSubscription(config: MercadoPagoConfig, id: string): Promise<MercadoPagoSubscription> {
  return parseSubscription(await requestMercadoPago(config, `/preapproval/${encodeURIComponent(id)}`, 'GET'));
}

export async function getMercadoPagoAuthorizedPayment(
  config: MercadoPagoConfig,
  id: string,
): Promise<{ subscriptionId: string; paymentStatus: string | null }> {
  const value = await requestMercadoPago(config, `/authorized_payments/${encodeURIComponent(id)}`, 'GET');
  if (!isRecord(value)) throw new MercadoPagoError('Resposta inválida do Mercado Pago.');
  const subscriptionId =
    typeof value.preapproval_id === 'string' ? value.preapproval_id : typeof value.preapproval_id === 'number' ? String(value.preapproval_id) : '';
  if (!subscriptionId) throw new MercadoPagoError('A cobrança não está vinculada a uma assinatura.');
  const payment = isRecord(value.payment) ? value.payment : null;
  return { subscriptionId, paymentStatus: payment && typeof payment.status === 'string' ? payment.status : null };
}

export async function cancelMercadoPagoSubscription(
  config: MercadoPagoConfig,
  id: string,
): Promise<MercadoPagoSubscription> {
  const subscription = parseSubscription(
    await requestMercadoPago(config, `/preapproval/${encodeURIComponent(id)}`, 'PUT', { status: 'cancelled' }),
  );
  if (subscription.status !== 'cancelled') throw new MercadoPagoError('O Mercado Pago não confirmou o cancelamento.');
  return subscription;
}

export function verifyMercadoPagoWebhookSignature(input: {
  signature: string | undefined;
  requestId: string | undefined;
  dataId: string | undefined;
  secret: string | undefined;
}): boolean {
  if (!input.signature || !input.dataId || !input.secret) return false;

  const parts = input.signature.split(',').map((part) => {
    const separator = part.indexOf('=');
    return [
      separator < 0 ? part.trim().toLowerCase() : part.slice(0, separator).trim().toLowerCase(),
      separator < 0 ? '' : part.slice(separator + 1).trim(),
    ];
  });
  const timestamp = parts.find(([key]) => key === 'ts')?.[1];
  const signatures = parts.filter(([key]) => key === 'v1').map(([, value]) => value);
  if (!timestamp || !/^\d+$/.test(timestamp) || !signatures.length) return false;

  const manifestParts = [`id:${input.dataId}`];
  if (input.requestId) manifestParts.push(`request-id:${input.requestId}`);
  manifestParts.push(`ts:${timestamp}`);
  const manifest = `${manifestParts.join(';')};`;
  const expected = createHmac('sha256', input.secret).update(manifest).digest();
  return signatures.some((signature) => {
    if (!signature || !/^[a-f\d]{64}$/i.test(signature)) return false;
    return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
  });
}
