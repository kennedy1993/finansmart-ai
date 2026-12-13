import type { CreditCard, Goal, ISODate, Transaction, TransactionInput } from '@/domain/types';

export type IntentId =
  | 'register_transaction'
  | 'spending_total'
  | 'income_total'
  | 'balance'
  | 'savings'
  | 'top_category'
  | 'category_spending'
  | 'largest_expense'
  | 'compare_periods'
  | 'projection'
  | 'savings_plan'
  | 'goal_plan'
  | 'reduce_expenses'
  | 'goals_status'
  | 'cards_status'
  | 'financial_summary'
  | 'explain_concept'
  | 'greeting'
  | 'thanks'
  | 'help'
  | 'fallback';

/** Dados que o assistente pode consultar. Nada além disso é usado nas respostas. */
export interface AssistantContext {
  transactions: Transaction[];
  goals: Goal[];
  cards: CreditCard[];
  today: ISODate;
  userName?: string;
}

export type Tone = 'income' | 'expense' | 'accent' | 'neutral';

export type ReplyBlock =
  | { kind: 'stats'; items: Array<{ label: string; value: string; tone?: Tone; hint?: string }> }
  | { kind: 'bars'; title?: string; items: Array<{ label: string; value: number; display: string; hint?: string }> };

export interface ReplyAction {
  label: string;
  to: string;
}

export interface AssistantReply {
  intent: IntentId;
  /** Texto com marcação mínima: **negrito**, linhas iniciadas por "- " viram lista. */
  text: string;
  blocks?: ReplyBlock[];
  /** Transação proposta a partir de uma mensagem — só é salva após confirmação do usuário. */
  draft?: TransactionInput;
  actions?: ReplyAction[];
  suggestions?: string[];
  /** Origem da resposta, exibida discretamente na interface. */
  source: 'local' | 'remote';
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

/**
 * Provedor de respostas. Hoje existe o motor local (regras + cálculos);
 * um provedor de LLM (ex.: Claude API) pode ser plugado via backend seguro.
 */
export interface AssistantProvider {
  readonly id: string;
  readonly label: string;
  readonly mode: 'local' | 'remote';
  reply(message: string, context: AssistantContext, history: ChatTurn[]): Promise<AssistantReply>;
}
