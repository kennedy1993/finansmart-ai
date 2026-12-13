import { createHash, randomBytes } from 'node:crypto';
import type { Queryable } from '../db/index.ts';

export type AuthTokenPurpose = 'verify_email' | 'reset_password';

export const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
export const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;

export function hashAuthToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function issueAuthToken(
  db: Queryable,
  userId: string,
  purpose: AuthTokenPurpose,
  now = new Date(),
): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(now.getTime() + (purpose === 'verify_email' ? EMAIL_VERIFICATION_TTL_MS : PASSWORD_RESET_TTL_MS));
  await db.run('DELETE FROM auth_tokens WHERE user_id = ? AND purpose = ?', [userId, purpose]);
  await db.run(
    'INSERT INTO auth_tokens (token_hash, user_id, purpose, created_at, expires_at) VALUES (?, ?, ?, ?, ?)',
    [hashAuthToken(token), userId, purpose, now.toISOString(), expiresAt.toISOString()],
  );
  return token;
}
