/**
 * Provedores do assistente.
 *
 * - LocalRuleProvider: ativo por padrão. Interpreta a mensagem com regras em TypeScript
 *   e calcula as respostas sobre os dados do app. Não usa nenhuma API externa.
 * - RemoteProxyProvider: usa um LLM (Groq) através do backend do app (/api/assistant,
 *   exige login). Só é ativado se `VITE_ASSISTANT_API_URL` estiver definido. Nenhuma chave de
 *   API fica no frontend: a chave vive no servidor que recebe esta requisição.
 */
import { api, ApiError } from '@/services/api/client';
import { calcTotals, filterByMonth, goalProgress, monthlySeries, totalsByCategory } from '@/lib/finance';
import { monthKey } from '@/utils/date';
import { answer } from './engine';
import type { AssistantContext, AssistantProvider, AssistantReply, ChatTurn } from './types';

export class LocalRuleProvider implements AssistantProvider {
  readonly id = 'local-rules';
  readonly label = 'Modo demonstrativo inteligente';
  readonly mode = 'local' as const;

  async reply(message: string, context: AssistantContext): Promise<AssistantReply> {
    return answer(message, context);
  }
}

/** Resumo agregado enviado ao backend: totais e categorias, sem dados pessoais desnecessários. */
export function buildFinancialSnapshot(ctx: AssistantContext) {
  const key = monthKey(ctx.today);
  return {
    today: ctx.today,
    currentMonth: calcTotals(filterByMonth(ctx.transactions, key)),
    lastSixMonths: monthlySeries(ctx.transactions, key, 6),
    currentMonthByCategory: totalsByCategory(filterByMonth(ctx.transactions, key)),
    goals: ctx.goals.map((g) => ({
      name: g.name,
      targetAmount: g.targetAmount,
      currentAmount: g.currentAmount,
      deadline: g.deadline ?? null,
      progress: goalProgress(g),
    })),
    cards: ctx.cards.map((c) => ({ name: c.name, limit: c.limit, usedLimit: c.usedLimit })),
  };
}

export class RemoteProxyProvider implements AssistantProvider {
  readonly id = 'remote-proxy';
  readonly label = 'IA conectada';
  readonly mode = 'remote' as const;
  private readonly endpoint: string;
  private readonly fallback = new LocalRuleProvider();

  constructor(endpoint: string) {
    this.endpoint = endpoint;
  }

  async reply(message: string, context: AssistantContext, history: ChatTurn[]): Promise<AssistantReply> {
    // Registro de transações continua local: exige confirmação e não depende do LLM.
    const local = answer(message, context);
    if (local.intent === 'register_transaction') return local;

    try {
      // Mesmo cliente da API: envia o cookie de sessão e o cabeçalho anti-CSRF.
      const data: unknown = await api('POST', this.endpoint, {
        body: { message, history: history.slice(-10), snapshot: buildFinancialSnapshot(context) },
        signal: AbortSignal.timeout(30_000),
      });
      if (!data || typeof data !== 'object' || typeof (data as { text?: unknown }).text !== 'string') {
        throw new Error('Resposta inválida do servidor');
      }
      return { intent: local.intent, text: (data as { text: string }).text, source: 'remote' };
    } catch (error) {
      const reply = await this.fallback.reply(message, context);
      if (error instanceof ApiError && error.code === 'AI_MONTHLY_QUOTA') {
        return {
          ...reply,
          text: `${reply.text}\n\nVocê atingiu a cota mensal da IA conectada. Continuarei respondendo no modo local.`,
          source: 'local',
        };
      }
      return { ...reply, text: `${reply.text}\n\n(O serviço de IA não respondeu; esta resposta veio do modo local.)` };
    }
  }
}

export function createAssistantProvider(): AssistantProvider {
  const endpoint = import.meta.env.VITE_ASSISTANT_API_URL as string | undefined;
  return endpoint ? new RemoteProxyProvider(endpoint) : new LocalRuleProvider();
}
