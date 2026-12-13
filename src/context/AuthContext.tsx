import { createContext, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { UNAUTHORIZED_EVENT } from '@/services/api/client';
import { authService, type User } from '@/services/authService';
import { clearLocalAppData } from '@/services/storage/localStorageStore';

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous' | 'error';

export interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  login(email: string, password: string): Promise<void>;
  register(input: { name: string; email: string; password: string; withDemo: boolean }): Promise<void>;
  logout(): Promise<void>;
  updateName(name: string): Promise<void>;
  deleteAccount(password: string): Promise<void>;
  /** Retorna `true` uma única vez após um cadastro que pediu dados de demonstração. */
  consumeDemoRequest(): boolean;
  retry(): void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<User | null>(null);
  const demoRequested = useRef(false);

  const check = useCallback(async () => {
    setStatus('loading');
    try {
      const current = await authService.me();
      setUser(current);
      setStatus(current ? 'authenticated' : 'anonymous');
    } catch {
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  // Sessão expirada em qualquer chamada da API → volta para o login.
  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
      setStatus('anonymous');
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const next = await authService.login(email, password);
    setUser(next);
    setStatus('authenticated');
  }, []);

  const register = useCallback(async (input: { name: string; email: string; password: string; withDemo: boolean }) => {
    const next = await authService.register(input.name, input.email, input.password);
    demoRequested.current = input.withDemo;
    setUser(next);
    setStatus('authenticated');
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      clearLocalAppData();
      setUser(null);
      setStatus('anonymous');
    }
  }, []);

  const updateName = useCallback(async (name: string) => {
    setUser(await authService.updateName(name));
  }, []);

  const deleteAccount = useCallback(async (password: string) => {
    await authService.deleteAccount(password);
    clearLocalAppData();
    setUser(null);
    setStatus('anonymous');
  }, []);

  const consumeDemoRequest = useCallback(() => {
    const requested = demoRequested.current;
    demoRequested.current = false;
    return requested;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, login, register, logout, updateName, deleteAccount, consumeDemoRequest, retry: () => void check() }),
    [status, user, login, register, logout, updateName, deleteAccount, consumeDemoRequest, check],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
