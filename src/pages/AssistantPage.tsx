import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowUp, Eraser, Info, Sparkles, UserRound } from 'lucide-react';
import { DEFAULT_SUGGESTIONS } from '@/services/assistant/engine';
import { type ChatMessage, useAssistantChat } from '@/hooks/useAssistantChat';
import { useFinance } from '@/hooks/useFinance';
import { ButtonLink, IconButton } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DraftCard } from '@/components/assistant/DraftCard';
import { MessageText, ReplyBlocks } from '@/components/assistant/MessageContent';
import { TransactionFormModal } from '@/components/transactions/TransactionFormModal';
import { cn } from '@/utils/cn';

function Avatar() {
  return (
    <div className="grid size-8 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-accent to-accent-blue text-white shadow-lg shadow-accent/25">
      <Sparkles className="size-4" aria-hidden />
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex gap-3" role="status" aria-label="O assistente está digitando">
      <Avatar />
      <div className="flex items-center gap-1 rounded-2xl rounded-tl-md border border-line bg-surface-2 px-4 py-3.5">
        {[0, 150, 300].map((d) => (
          <span key={d} className="typing-dot size-1.5 rounded-full bg-ink-muted" style={{ animationDelay: `${d}ms` }} />
        ))}
      </div>
    </div>
  );
}

export default function AssistantPage() {
  const { profile, hasDemoData } = useFinance();
  const chat = useAssistantChat();
  const { messages, thinking, send, usage, usageError } = chat;
  const [input, setInput] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [editingDraft, setEditingDraft] = useState<ChatMessage | null>(null);
  const [params, setParams] = useSearchParams();
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const handledQuery = useRef(false);

  // Pergunta vinda de outra tela (ex.: alerta do dashboard): /assistente?q=...
  useEffect(() => {
    const q = params.get('q');
    if (q && !handledQuery.current) {
      handledQuery.current = true;
      setParams({}, { replace: true });
      void send(q);
    }
  }, [params, setParams, send]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages.length, thinking]);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!input.trim()) return;
    void send(input);
    setInput('');
    inputRef.current?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
  const suggestions = messages.length === 0 ? DEFAULT_SUGGESTIONS : (lastAssistant?.suggestions ?? []);
  const firstName = profile.name.trim().split(' ')[0];
  const isLocal = chat.provider.mode === 'local';

  return (
    <div className="flex h-[calc(100dvh-205px)] min-h-[440px] flex-col lg:h-[calc(100dvh-88px)]">
      <div className="card flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* Cabeçalho */}
        <div className="flex items-center gap-3 border-b border-line px-4 py-3.5 sm:px-5">
          <Avatar />
          <div className="min-w-0 flex-1">
            <h1 className="text-sm font-semibold text-ink">FinanSmart Assistant</h1>
            <p className="flex items-center gap-1.5 text-[11px] text-ink-subtle">
              <span className={cn('size-1.5 rounded-full', isLocal ? 'bg-warning' : 'bg-income')} aria-hidden />
              {chat.provider.label}
              <span className="group relative inline-flex">
                <button type="button" className="rounded text-ink-subtle hover:text-ink" aria-describedby="mode-tip" aria-label="Sobre o modo do assistente">
                  <Info className="size-3" aria-hidden />
                </button>
                <span
                  id="mode-tip"
                  role="tooltip"
                  className="pointer-events-none absolute top-5 left-1/2 z-20 w-64 -translate-x-1/2 rounded-lg border border-line-strong bg-surface-2 p-2.5 text-[11px] leading-relaxed text-ink-muted opacity-0 shadow-xl transition group-focus-within:opacity-100 group-hover:opacity-100"
                >
                  {isLocal
                    ? 'Nenhuma API de IA está conectada. As respostas são geradas por regras de interpretação de linguagem e cálculos feitos sobre os seus dados registrados, sem inventar números.'
                    : 'As perguntas são enviadas a um serviço de IA configurado. Registros de transações continuam sendo processados localmente.'}
                </span>
              </span>
            </p>
          </div>
          {messages.length > 0 && <IconButton icon={Eraser} label="Limpar conversa" onClick={() => setConfirmClear(true)} />}
        </div>

        {/* Mensagens */}
        <div ref={scrollRef} className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6" aria-live="polite" aria-relevant="additions">
          {messages.length === 0 && (
            <div className="mx-auto flex max-w-lg flex-col items-center pt-4 text-center sm:pt-10">
              <div className="relative">
                <div className="absolute inset-0 rounded-3xl bg-accent/30 blur-2xl" aria-hidden />
                <div className="relative grid size-16 place-items-center rounded-3xl bg-gradient-to-br from-accent to-accent-blue text-white shadow-xl">
                  <Sparkles className="size-7" aria-hidden />
                </div>
              </div>
              <h2 className="mt-5 text-xl font-semibold tracking-tight text-ink">
                Olá{firstName ? `, ${firstName}` : ''}! Como posso ajudar?
              </h2>
              <p className="mt-2 text-sm text-ink-muted">
                Pergunte sobre seus gastos, economia, metas e cartões, ou registre uma transação escrevendo algo como
                <span className="text-ink"> "gastei 45 no mercado hoje"</span>.
              </p>
              {hasDemoData && (
                <p className="mt-3 rounded-lg border border-warning/25 bg-warning/[0.06] px-3 py-1.5 text-xs text-ink-muted">
                  As respostas usarão os dados de demonstração carregados.
                </p>
              )}
            </div>
          )}

          {messages.map((m) =>
            m.role === 'user' ? (
              <div key={m.id} className="animate-fade-up flex justify-end gap-3">
                <div className="max-w-[85%] rounded-2xl rounded-tr-md bg-gradient-to-br from-accent-strong to-accent px-4 py-2.5 text-sm text-white shadow-lg shadow-accent/15 sm:max-w-[70%]">
                  {m.text}
                </div>
                <div className="hidden size-8 shrink-0 place-items-center rounded-xl bg-surface-3 text-ink-muted sm:grid" aria-hidden>
                  <UserRound className="size-4" />
                </div>
              </div>
            ) : (
              <div key={m.id} className="animate-fade-up flex gap-3">
                <Avatar />
                <div className="max-w-[92%] min-w-0 rounded-2xl rounded-tl-md border border-line bg-surface-2/80 px-4 py-3 text-sm leading-relaxed text-ink-muted sm:max-w-[80%]">
                  <MessageText text={m.text} />
                  {m.blocks && m.blocks.length > 0 && <ReplyBlocks blocks={m.blocks} />}
                  {m.draft && m.draftStatus && (
                    <DraftCard
                      draft={m.draft}
                      status={m.draftStatus}
                      busy={chat.savingDraftId === m.id}
                      onConfirm={() => void chat.confirmDraft(m)}
                      onEdit={() => setEditingDraft(m)}
                      onCancel={() => chat.cancelDraft(m)}
                    />
                  )}
                  {m.actions && m.actions.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {m.actions.map((a) => (
                        <ButtonLink key={a.to + a.label} to={a.to} variant="secondary" size="sm">
                          {a.label}
                        </ButtonLink>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ),
          )}
          {thinking && <TypingIndicator />}
        </div>

        {/* Sugestões + entrada */}
        <div className="border-t border-line bg-surface/60 px-3 pt-3 pb-3 sm:px-5">
          {suggestions.length > 0 && !thinking && (
            <div className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Sugestões de perguntas">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void send(s)}
                  className="shrink-0 rounded-full border border-line bg-surface-2 px-3 py-1.5 text-xs text-ink-muted transition hover:border-accent/40 hover:text-ink"
                >
                  {s}
                </button>
              ))}
            </div>
          )}
          <form onSubmit={submit} className="flex items-end gap-2">
            <label htmlFor="chat-input" className="sr-only">
              Mensagem para o assistente
            </label>
            <textarea
              id="chat-input"
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              rows={1}
              maxLength={500}
              placeholder="Pergunte algo ou registre um gasto…"
              className="input max-h-32 min-h-11 flex-1 resize-none py-2.5 [field-sizing:content]"
            />
            <button
              type="submit"
              disabled={!input.trim() || thinking}
              aria-label="Enviar mensagem"
              className="grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-b from-accent to-accent-strong text-white shadow-lg shadow-accent/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowUp className="size-5" aria-hidden />
            </button>
          </form>
          <p className="mt-2 text-center text-[10px] text-ink-subtle">
            Respostas educativas baseadas nos seus registros. Não constituem aconselhamento financeiro profissional.
          </p>
          {chat.provider.mode === 'remote' && (
            <p className="mt-1 text-center text-[10px] text-ink-subtle" role="status">
              {usage
                ? `Plano ${usage.plan === 'pro' ? 'Pro' : 'Free'}: ${usage.used} de ${usage.limit} perguntas remotas neste mês. Ao atingir a cota, o modo local continua disponível.`
                : usageError ?? 'Carregando cota de uso da IA…'}
            </p>
          )}
        </div>
      </div>

      <TransactionFormModal
        open={Boolean(editingDraft)}
        initial={editingDraft?.draft}
        onClose={() => setEditingDraft(null)}
        onSaved={(saved) => {
          if (editingDraft) chat.markDraftSaved(editingDraft, saved);
        }}
      />
      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="Limpar conversa?"
        message="O histórico do chat será apagado. Suas transações, metas e cartões não serão afetados."
        confirmLabel="Limpar conversa"
        onConfirm={() => chat.clear()}
      />
    </div>
  );
}
