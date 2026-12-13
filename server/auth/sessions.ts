import { createHash, randomBytes } from 'node:crypto';
import type { Queryable } from '../db/index.ts';

export const SESSION_COOKIE = 'fs_session';
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 dias

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

/** No banco fica só o SHA-256 do token: um vazamento da tabela não permite sequestrar sessões. */
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export async function createSession(db: Queryable, userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString('base64url');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
  await db.run('INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)', [
    hashToken(token),
    userId,
    now.toISOString(),
    expiresAt.toISOString(),
  ]);
  return { token, expiresAt };
}

export async function findSessionUser(db: Queryable, token: string): Promise<PublicUser | null> {
  if (!token || token.length > 100) return null;
  const rows = await db.query<{ id: string; name: string; email: string; created_at: string }>(
    `SELECT u.id, u.name, u.email, u.created_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = ? AND s.expires_at > ?`,
    [hashToken(token), new Date().toISOString()],
  );
  const row = rows[0];
  return row ? { id: row.id, name: row.name, email: row.email, createdAt: row.created_at } : null;
}

export async function deleteSession(db: Queryable, token: string): Promise<void> {
  await db.run('DELETE FROM sessions WHERE id = ?', [hashToken(token)]);
}

export async function deleteExpiredSessions(db: Queryable): Promise<number> {
  return db.run('DELETE FROM sessions WHERE expires_at <= ?', [new Date().toISOString()]);
}
