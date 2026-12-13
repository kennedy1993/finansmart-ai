export interface ResendConfig {
  apiKey?: string;
  from?: string;
  appBaseUrl: string;
}

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export class EmailDeliveryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EmailDeliveryError';
  }
}

export function isEmailConfigured(config: ResendConfig): boolean {
  return Boolean(config.apiKey?.trim() && config.from?.trim() && config.appBaseUrl.trim());
}

export async function sendEmail(config: ResendConfig, message: EmailMessage): Promise<void> {
  if (!isEmailConfigured(config)) throw new EmailDeliveryError('O envio de e-mail não está configurado.');

  let response: Response;
  try {
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey!.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: config.from!.trim(),
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new EmailDeliveryError('Não foi possível conectar ao serviço de e-mail.');
  }

  if (!response.ok) throw new EmailDeliveryError(`O serviço de e-mail respondeu com HTTP ${response.status}.`);
}

export function emailLink(config: ResendConfig, path: string, token: string): string {
  return `${config.appBaseUrl.replace(/\/+$/, '')}/${path}#${token}`;
}
