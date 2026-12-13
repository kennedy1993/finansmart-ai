import { z } from 'zod';
import { api, ApiError } from './api/client';

export const userSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  createdAt: z.string(),
});
export type User = z.infer<typeof userSchema>;

function parseUser(data: unknown): User {
  const result = userSchema.safeParse((data as { user?: unknown } | null)?.user);
  if (!result.success) throw new ApiError(500, 'Resposta inesperada do servidor.');
  return result.data;
}

export const authService = {
  /** Usuário da sessão atual, ou `null` se não houver sessão válida. */
  async me(): Promise<User | null> {
    try {
      return parseUser(await api('GET', '/api/auth/me', { silent401: true }));
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  },
  async login(email: string, password: string): Promise<User> {
    return parseUser(await api('POST', '/api/auth/login', { body: { email, password }, silent401: true }));
  },
  async register(name: string, email: string, password: string, acceptTerms: boolean): Promise<void> {
    await api('POST', '/api/auth/register', { body: { name, email, password, acceptTerms } });
  },
  async verifyEmail(token: string): Promise<void> {
    await api('POST', '/api/auth/verify-email', { body: { token }, silent401: true });
  },
  async resendVerification(email: string): Promise<void> {
    await api('POST', '/api/auth/resend-verification', { body: { email }, silent401: true });
  },
  async requestPasswordReset(email: string): Promise<void> {
    await api('POST', '/api/auth/password-reset/request', { body: { email }, silent401: true });
  },
  async resetPassword(token: string, password: string): Promise<void> {
    await api('POST', '/api/auth/password-reset', { body: { token, password }, silent401: true });
  },
  async logout(): Promise<void> {
    await api('POST', '/api/auth/logout', { silent401: true });
  },
  async updateName(name: string): Promise<User> {
    return parseUser(await api('PATCH', '/api/auth/me', { body: { name } }));
  },
  async deleteAccount(password: string): Promise<void> {
    await api('DELETE', '/api/auth/me', { body: { password }, silent401: true });
  },
};
