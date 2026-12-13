import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Transaction, TransactionInput } from '@/domain/types';
import { createAssistantProvider } from '@/services/assistant/providers';
import { fetchAssistantUsage, type AssistantUsage } from '@/services/assistant/usage';
import type { AssistantReply, ChatTurn, ReplyAction, ReplyBlock } from '@/services/assistant/types';
import { settingsService } from '@/services/settingsService';
import { formatBRL } from '@/utils/format';
import { createId } from '@/utils/id';
import type { DraftStatus } from '@/components/assistant/DraftCard';
import { useCurrentUser } from './useAuth';
import { useFinance } from './useFinance';
import { useToday } from './useToday';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  blocks?: ReplyBlock[];
  actions?: ReplyAction[];
  suggestions?: string[];
  draft?: TransactionInput;
  draftStatus?: DraftStatus;
  source?: AssistantReply['source'];
}

const MAX_STORED = 60;
const MIN_TYPING_MS = 450;

function isChatMessage(v: unknown): v is ChatMessage {
  if (!v || typeof v !== 'object') return false;
  const m = v as Partial<ChatMessage>;
  return typeof m.id === 'string' && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string';
}

/** Estado do chat: envia mensagens ao provedor, persiste o histórico e trata rascunhos de transação. */
export function useAssistantChat() {
  const { transactions, goals, cards, profile, addTransaction } = useFinance();
  const today = useToday();
  const userId = useCurrentUser().id;
  const provider = useMemo(() => createAssistantProvider(), []);

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const stored = settingsService.getChat<unknown>(userId, []);
    return Array.isArray(stored) ? stored.filter(isChatMessage) : [];
  });
  const [thinking, setThinking] = useState(false);
  const [savingDraftId, setSavingDraftId] = useState<string | null>(null);
  const [usage, setUsage] = useState<AssistantUsage | null>(null);
  const [usageError, setUsageError] = useState<string | null>(null);

  const refreshUsage = useCallback(async () => {
    try {
      setUsage(await fetchAssistantUsage());
      setUsageError(null);
    } catch (error) {
      setUsage(null);
      setUsageError(error instanceof Error ? error.message : 'Não foi possível carregar sua cota da IA.');
    }
  }, []);

  useEffect(() => {
    if (provider.mode === 'remote') void refreshUsage();
  }, [provider.mode, refreshUsage]);

  // Contexto sempre atualizado sem recriar o callback a cada mudança de dados.
  const contextRef = useRef({ transactions, goals, cards, today, userName: profile.name.split(' ')[0] || undefined });
  contextRef.current = { transactions, goals, cards, today, userName: profile.name.split(' ')[0] || undefined };
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  useEffect(() => {
    try {
      settingsService.saveChat(userId, messages.slice(-MAX_STORED));
    } catch {
      // Falha ao persistir o histórico não deve impedir o uso do chat.
    }
  }, [messages, userId]);

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim().slice(0, 500);
      if (!text || thinking) return;
      const userMsg: ChatMessage = { id: createId(), role: 'user', text, createdAt: new Date().toISOString() };
      setMessages((prev) => [...prev, userMsg]);
      setThinking(true);
      const started = Date.now();
      try {
        const history: ChatTurn[] = messagesRef.current.map((m) => ({ role: m.role, text: m.text }));
        const reply = await provider.reply(text, contextRef.current, history);
        if (provider.mode === 'remote') await refreshUsage();
        const wait = MIN_TYPING_MS - (Date.now() - started);
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        setMessages((prev) => [
          ...prev,
          {
            id: createId(),
            role: 'assistant',
            text: reply.text,
            createdAt: new Date().toISOString(),
            blocks: reply.blocks,
            actions: reply.actions,
            suggestions: reply.suggestions,
            draft: reply.draft,
            draftStatus: reply.draft ? 'pending' : undefined,
            source: reply.source,
          },
        ]);
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: createId(),
            role: 'assistant',
            text: 'Tive um problema para processar sua mensagem. Pode tentar novamente?',
            createdAt: new Date().toISOString(),
          },
        ]);
      } finally {
        setThinking(false);
      }
    },
    [provider, refreshUsage, thinking],
  );

  const setDraftStatus = useCallback((id: string, status: DraftStatus) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, draftStatus: status } : m)));
  }, []);

  const pushAssistant = useCallback((text: string) => {
    setMessages((prev) => [...prev, { id: createId(), role: 'assistant', text, createdAt: new Date().toISOString(), source: 'local' }]);
  }, []);

  const confirmDraft = useCallback(
    async (message: ChatMessage) => {
      if (!message.draft || message.draftStatus !== 'pending') return;
      setSavingDraftId(message.id);
      try {
        const saved = await addTransaction(message.draft);
        setDraftStatus(message.id, 'saved');
        pushAssistant(savedText(saved));
      } catch {
        pushAssistant('Não consegui salvar a transação. Tente novamente ou registre pela página Transações.');
      } finally {
        setSavingDraftId(null);
      }
    },
    [addTransaction, pushAssistant, setDraftStatus],
  );

  const markDraftSaved = useCallback(
    (message: ChatMessage, saved: Transaction) => {
      setDraftStatus(message.id, 'saved');
      pushAssistant(savedText(saved));
    },
    [pushAssistant, setDraftStatus],
  );

  const cancelDraft = useCallback(
    (message: ChatMessage) => {
      setDraftStatus(message.id, 'cancelled');
      pushAssistant('Tudo bem, não registrei nada.');
    },
    [pushAssistant, setDraftStatus],
  );

  const clear = useCallback(() => {
    setMessages([]);
    settingsService.clearChat(userId);
  }, [userId]);

  return {
    messages,
    thinking,
    send,
    confirmDraft,
    markDraftSaved,
    cancelDraft,
    clear,
    provider,
    savingDraftId,
    usage,
    usageError,
  };
}

function savedText(t: Transaction) {
  return `Pronto! ${t.type === 'income' ? 'Receita' : 'Despesa'} de **${formatBRL(t.amount)}** ("${t.description}") registrada. Os indicadores já foram atualizados.`;
}
