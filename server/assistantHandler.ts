/**
 * Backend do FinanSmart Assistant: recebe a pergunta + um resumo agregado dos dados
 * e consulta um LLM na Groq. Roda SOMENTE no servidor — a chave nunca chega ao navegador.
 *
 * Exposto em POST /api/assistant (server/api.ts), somente para usuários autenticados.
 */
import { z } from 'zod';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_MODEL = 'openai/gpt-oss-120b';
const MAX_BODY_BYTES = 40_000;

const requestSchema = z.object({
  message: z.string().trim().min(1).max(500),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().max(4000) }))
    .max(10)
    .default([]),
  snapshot: z.record(z.string(), z.unknown()),
});

export interface AssistantEnv {
  GROQ_API_KEY?: string;
  GROQ_MODEL?: string;
}

export interface HandlerResult {
  status: number;
  body: { text: string } | { error: string };
}

const SYSTEM_PROMPT = `Você é o FinanSmart Assistant, assistente financeiro pessoal do app FinanSmart AI.

Regras obrigatórias:
- Responda sempre em português do Brasil, com tom acolhedor, claro e objetivo.
- Use SOMENTE os números presentes no JSON "dados_financeiros" enviado junto com a pergunta. Nunca invente transações, saldos, valores ou datas. Se os dados não forem suficientes, diga isso claramente.
- Ao fazer contas, seja exato. Valores em reais no formato R$ 1.250,00 e datas no formato DD/MM/AAAA.
- O mês corrente pode estar incompleto (veja "today"); considere isso ao comparar meses.
- Suas recomendações são educativas: não são aconselhamento financeiro profissional. Não recomende produtos financeiros específicos e não prometa rentabilidade.
- O app não tem conexão com bancos; os dados são os que o usuário registrou.
- Para registrar transações, oriente o usuário a escrever algo como "gastei 45 no mercado hoje" — o app trata isso localmente.

Formatação (o app só renderiza isto):
- **negrito** para destacar números importantes;
- listas com linhas começando por "- ";
- parágrafos separados por linha em branco.
Não use títulos (#), tabelas, código ou links. Seja conciso: no máximo ~180 palavras.`;

export async function handleAssistantRequest(
  raw: unknown,
  env: AssistantEnv,
  beforeProviderRequest?: () => Promise<void>,
): Promise<HandlerResult> {
  const apiKey = env.GROQ_API_KEY?.trim();
  if (!apiKey) return { status: 503, body: { error: 'Assistente remoto não configurado.' } };

  const parsed = requestSchema.safeParse(raw);
  if (!parsed.success) return { status: 400, body: { error: 'Requisição inválida.' } };
  const { message, history, snapshot } = parsed.data;
  if (JSON.stringify(snapshot).length > MAX_BODY_BYTES) {
    return { status: 413, body: { error: 'Dados enviados excedem o limite.' } };
  }
  await beforeProviderRequest?.();

  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...history.map((h) => ({ role: h.role, content: h.text })),
    {
      role: 'user',
      content: `dados_financeiros:\n${JSON.stringify(snapshot)}\n\npergunta: ${message}`,
    },
  ];

  let res: Response;
  try {
    res = await fetch(GROQ_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: env.GROQ_MODEL?.trim() || DEFAULT_MODEL,
        messages,
        temperature: 0.3,
        max_completion_tokens: 2048,
      }),
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    return { status: 504, body: { error: 'O serviço de IA não respondeu a tempo.' } };
  }

  if (!res.ok) {
    // Não repassamos detalhes do provedor ao navegador.
    const status = res.status === 429 ? 429 : 502;
    return { status, body: { error: status === 429 ? 'Limite de uso da IA atingido. Tente em instantes.' : 'Falha ao consultar o serviço de IA.' } };
  }

  const data = (await res.json().catch(() => null)) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  } | null;
  const text = data?.choices?.[0]?.message?.content?.trim();
  if (!text) return { status: 502, body: { error: 'Resposta vazia do serviço de IA.' } };
  return { status: 200, body: { text } };
}

export { MAX_BODY_BYTES };
