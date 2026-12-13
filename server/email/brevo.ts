export interface BrevoConfig {
  apiKey?: string;
  from?: string;
  appBaseUrl: string;
}

interface Sender {
  email: string;
  name?: string;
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

function parseSender(value: string): Sender | undefined {
  const match = /^(.*?)\s*<([^<>]+)>$/.exec(value.trim());
  const email = (match?.[2] ?? value).trim();
  const name = match?.[1].trim().replace(/^["']|["']$/g, '');
  if (!/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(email)) return undefined;
  return { email, ...(name ? { name } : {}) };
}

export function isEmailConfigured(config: BrevoConfig): boolean {
  return Boolean(
    config.apiKey?.trim() &&
      config.from?.trim() &&
      config.appBaseUrl.trim() &&
      parseSender(config.from),
  );
}

export async function sendEmail(config: BrevoConfig, message: EmailMessage): Promise<void> {
  const apiKey = config.apiKey?.trim();
  const sender = config.from?.trim() ? parseSender(config.from) : undefined;
  if (!apiKey || !sender || !config.appBaseUrl.trim()) {
    throw new EmailDeliveryError('O envio de e-mail não está configurado.');
  }

  let response: Response;
  try {
    response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender,
        to: [{ email: message.to }],
        subject: message.subject,
        textContent: message.text,
        htmlContent: message.html,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new EmailDeliveryError('Não foi possível conectar ao serviço de e-mail.');
  }

  if (!response.ok) throw new EmailDeliveryError(`O serviço de e-mail respondeu com HTTP ${response.status}.`);
}

export function emailLink(config: BrevoConfig, path: string, token: string): string {
  return `${config.appBaseUrl.replace(/\/+$/, '')}/${path}#${token}`;
}
