import { createHash, randomBytes } from 'node:crypto';

export const SESSION_COOKIE = 'aa_session';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const EXTENSION_TTL_MS = 90 * 24 * 60 * 60 * 1000;

export function newSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function isExpired(expiresAt: Date, now = new Date()): boolean {
  return expiresAt.getTime() <= now.getTime();
}
