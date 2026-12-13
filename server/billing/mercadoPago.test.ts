import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyMercadoPagoWebhookSignature } from './mercadoPago.ts';

describe('assinatura de webhook do Mercado Pago', () => {
  it('valida o HMAC com o manifesto oficial', () => {
    const dataId = 'Sub-ABC-123';
    const requestId = 'request-123';
    const timestamp = '1700000000';
    const secret = 'secret-for-test';
    const manifest = `id:${dataId};request-id:${requestId};ts:${timestamp};`;
    const signature = createHmac('sha256', secret).update(manifest).digest('hex');

    expect(
      verifyMercadoPagoWebhookSignature({
        signature: `ts=${timestamp},v1=${signature}`,
        requestId,
        dataId,
        secret,
      }),
    ).toBe(true);
    expect(
      verifyMercadoPagoWebhookSignature({
        signature: `ts=${timestamp},v1=${signature}`,
        requestId,
        dataId: dataId.toLowerCase(),
        secret,
      }),
    ).toBe(false);
  });

  it('rejeita assinatura ausente ou adulterada', () => {
    expect(
      verifyMercadoPagoWebhookSignature({
        signature: undefined,
        requestId: 'request-123',
        dataId: 'sub-1',
        secret: 'secret-for-test',
      }),
    ).toBe(false);
    expect(
      verifyMercadoPagoWebhookSignature({
        signature: 'ts=1700000000,v1=invalid',
        requestId: 'request-123',
        dataId: 'sub-1',
        secret: 'secret-for-test',
      }),
    ).toBe(false);
  });
});
