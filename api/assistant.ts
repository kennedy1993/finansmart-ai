/**
 * Função serverless (formato Vercel Functions, Web Request/Response).
 * Configure GROQ_API_KEY (e opcionalmente GROQ_MODEL) nas variáveis de ambiente do host.
 */
import { handleAssistantRequest, MAX_BODY_BYTES } from '../server/assistantHandler.ts';

export async function POST(request: Request): Promise<Response> {
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES + 10_000) return Response.json({ error: 'Requisição muito grande.' }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: 'JSON inválido.' }, { status: 400 });
  }
  const result = await handleAssistantRequest(body, {
    GROQ_API_KEY: process.env.GROQ_API_KEY,
    GROQ_MODEL: process.env.GROQ_MODEL,
  });
  return Response.json(result.body, { status: result.status });
}
