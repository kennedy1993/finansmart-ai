import { createContext, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CreditCard,
  CreditCardInput,
  Goal,
  GoalInput,
  Transaction,
  TransactionInput,
  UserProfile,
} from '@/domain/types';
import { buildDemoCards, buildDemoGoals, buildDemoTransactions } from '@/data/demoData';
import { cardService } from '@/services/cardService';
import { goalService } from '@/services/goalService';
import { settingsService } from '@/services/settingsService';
import { transactionService } from '@/services/transactionService';
import { sortByDateDesc } from '@/lib/finance';
import { useAuth, useCurrentUser } from '@/hooks/useAuth';

export type LoadStatus = 'loading' | 'ready' | 'error';

export interface FinanceContextValue {
  status: LoadStatus;
  error: string | null;
  transactions: Transaction[];
  goals: Goal[];
  cards: CreditCard[];
  profile: UserProfile;
  hasDemoData: boolean;

  addTransaction(input: TransactionInput): Promise<Transaction>;
  updateTransaction(current: Transaction, input: TransactionInput): Promise<Transaction>;
  deleteTransaction(id: string): Promise<void>;
  findDuplicateTransaction(input: TransactionInput, ignoreId?: string): Transaction | undefined;

  addGoal(input: GoalInput): Promise<Goal>;
  updateGoal(current: Goal, input: GoalInput): Promise<Goal>;
  deleteGoal(id: string): Promise<void>;

  addCard(input: CreditCardInput): Promise<CreditCard>;
  updateCard(current: CreditCard, input: CreditCardInput): Promise<CreditCard>;
  deleteCard(id: string): Promise<void>;

  saveProfile(profile: UserProfile): Promise<void>;
  clearDemoData(): Promise<number>;
  loadDemoData(): Promise<void>;
  clearAllData(): Promise<void>;
  reload(): Promise<void>;
}

export const FinanceContext = createContext<FinanceContextValue | null>(null);

async function seedDemo() {
  await transactionService.createMany(buildDemoTransactions());
  await goalService.createMany(buildDemoGoals());
  await cardService.createMany(buildDemoCards());
}

export function FinanceProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [cards, setCards] = useState<CreditCard[]>([]);
  const user = useCurrentUser();
  const { updateName, consumeDemoRequest } = useAuth();
  const profile = useMemo<UserProfile>(() => ({ name: user.name }), [user.name]);
  const seeding = useRef<Promise<void> | null>(null);

  const reload = useCallback(async () => {
    try {
      const [t, g, c] = await Promise.all([transactionService.list(), goalService.list(), cardService.list()]);
      setTransactions(sortByDateDesc(t));
      setGoals(g);
      setCards(c);
      setStatus('ready');
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar os dados.');
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Conta nova que pediu demonstração: semeia uma única vez (o ref sobrevive ao duplo efeito do StrictMode).
      seeding.current ??= consumeDemoRequest() ? seedDemo() : Promise.resolve();
      try {
        await seeding.current;
      } catch {
        // Se não for possível semear, o app segue vazio — o erro real aparece no reload.
      }
      if (!cancelled) await reload();
    })();
    return () => {
      cancelled = true;
    };
  }, [reload, consumeDemoRequest]);

  const addTransaction = useCallback(async (input: TransactionInput) => {
    const created = await transactionService.create(input);
    setTransactions((prev) => sortByDateDesc([created, ...prev]));
    return created;
  }, []);

  const updateTransaction = useCallback(async (current: Transaction, input: TransactionInput) => {
    const updated = await transactionService.update(current, input);
    setTransactions((prev) => sortByDateDesc(prev.map((t) => (t.id === updated.id ? updated : t))));
    return updated;
  }, []);

  const deleteTransaction = useCallback(async (id: string) => {
    await transactionService.remove(id);
    setTransactions((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const findDuplicateTransaction = useCallback(
    (input: TransactionInput, ignoreId?: string) => transactionService.findDuplicate(transactions, input, ignoreId),
    [transactions],
  );

  const addGoal = useCallback(async (input: GoalInput) => {
    const created = await goalService.create(input);
    setGoals((prev) => [...prev, created]);
    return created;
  }, []);

  const updateGoal = useCallback(async (current: Goal, input: GoalInput) => {
    const updated = await goalService.update(current, input);
    setGoals((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
    return updated;
  }, []);

  const deleteGoal = useCallback(async (id: string) => {
    await goalService.remove(id);
    setGoals((prev) => prev.filter((g) => g.id !== id));
  }, []);

  const addCard = useCallback(async (input: CreditCardInput) => {
    const created = await cardService.create(input);
    setCards((prev) => [...prev, created]);
    return created;
  }, []);

  const updateCard = useCallback(async (current: CreditCard, input: CreditCardInput) => {
    const updated = await cardService.update(current, input);
    setCards((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    return updated;
  }, []);

  const deleteCard = useCallback(async (id: string) => {
    await cardService.remove(id);
    setCards((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const saveProfile = useCallback((next: UserProfile) => updateName(next.name), [updateName]);

  const clearDemoData = useCallback(async () => {
    const counts = await Promise.all([transactionService.removeDemo(), goalService.removeDemo(), cardService.removeDemo()]);
    await reload();
    return counts.reduce((a, b) => a + b, 0);
  }, [reload]);

  const loadDemoData = useCallback(async () => {
    await Promise.all([transactionService.removeDemo(), goalService.removeDemo(), cardService.removeDemo()]);
    await seedDemo();
    await reload();
  }, [reload]);

  const clearAllData = useCallback(async () => {
    await Promise.all([transactionService.clear(), goalService.clear(), cardService.clear()]);
    settingsService.clearChat(user.id);
    await reload();
  }, [reload, user.id]);

  const hasDemoData = useMemo(
    () => transactions.some((t) => t.isDemo) || goals.some((g) => g.isDemo) || cards.some((c) => c.isDemo),
    [transactions, goals, cards],
  );

  const value = useMemo<FinanceContextValue>(
    () => ({
      status,
      error,
      transactions,
      goals,
      cards,
      profile,
      hasDemoData,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      findDuplicateTransaction,
      addGoal,
      updateGoal,
      deleteGoal,
      addCard,
      updateCard,
      deleteCard,
      saveProfile,
      clearDemoData,
      loadDemoData,
      clearAllData,
      reload,
    }),
    [
      status, error, transactions, goals, cards, profile, hasDemoData,
      addTransaction, updateTransaction, deleteTransaction, findDuplicateTransaction,
      addGoal, updateGoal, deleteGoal, addCard, updateCard, deleteCard,
      saveProfile, clearDemoData, loadDemoData, clearAllData, reload,
    ],
  );

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}
