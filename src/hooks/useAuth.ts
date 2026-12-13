import { useContext } from 'react';
import { AuthContext, type AuthContextValue } from '@/context/AuthContext';

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de <AuthProvider>.');
  return ctx;
}

/** Usuário logado (use apenas dentro das rotas protegidas). */
export function useCurrentUser() {
  const { user } = useAuth();
  if (!user) throw new Error('Nenhum usuário autenticado.');
  return user;
}
