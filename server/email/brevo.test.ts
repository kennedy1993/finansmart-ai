import { afterEach, describe, expect, it, vi } from 'vitest';
import { isEmailConfigured, sendEmail } from './brevo.ts';

describe('cliente de e-mail Brevo', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('envia remetente, destinatário e conteúdo no formato da API Brevo', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);

    await sendEmail(
      { apiKey: 'test-key', from: 'FinanSmart AI <no-reply@example.com>', appBaseUrl: 'https://finansmart.test' },
      {
        to: 'user@example.com',
        subject: 'Confirme seu e-mail',
        text: 'Confirme sua conta.',
        html: '<p>Confirme sua conta.</p>',
      },
    );

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init.headers).toEqual({ 'api-key': 'test-key', 'Content-Type': 'application/json' });
    expect(JSON.parse(String(init.body))).toEqual({
      sender: { email: 'no-reply@example.com', name: 'FinanSmart AI' },
      to: [{ email: 'user@example.com' }],
      subject: 'Confirme seu e-mail',
      textContent: 'Confirme sua conta.',
      htmlContent: '<p>Confirme sua conta.</p>',
    });
  });

  it('não considera um domínio sem endereço como remetente configurado', () => {
    expect(isEmailConfigured({ apiKey: 'test-key', from: 'appfinanceiro.com', appBaseUrl: 'https://finansmart.test' })).toBe(
      false,
    );
    expect(
      isEmailConfigured({
        apiKey: 'test-key',
        from: 'FinanSmart AI <no-reply@example.com>',
        appBaseUrl: 'https://finansmart.test',
      }),
    ).toBe(true);
  });
});
