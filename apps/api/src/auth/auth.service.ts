import { Inject, Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import { eq, lt } from 'drizzle-orm';
import { DB, type Db } from '../db/db';
import { sessions, users } from '../db/schema';
import { EXTENSION_TTL_MS, hashToken, isExpired, newSessionToken, SESSION_TTL_MS } from './session-token';

export type SessionUser = { id: string; email: string };

@Injectable()
export class AuthService {
  // verified against when the email is unknown so response time doesn't reveal it
  private readonly dummyHash = hash('dummy-password-for-timing');

  constructor(@Inject(DB) private readonly db: Db) {}

  async login(email: string, password: string): Promise<{ token: string; expiresAt: Date } | null> {
    const [user] = await this.db.select().from(users).where(eq(users.email, email)).limit(1);
    const ok = await verify(user?.passwordHash ?? (await this.dummyHash), password);
    if (!user || !ok) return null;

    await this.db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
    return this.newSession(user.id, SESSION_TTL_MS);
  }

  /** Long-lived session for the Chrome extension (ADR 0014); revoked like any session (logout / account delete). */
  extensionToken(userId: string) {
    return this.newSession(userId, EXTENSION_TTL_MS);
  }

  private async newSession(userId: string, ttlMs: number) {
    const token = newSessionToken();
    const expiresAt = new Date(Date.now() + ttlMs);
    await this.db.insert(sessions).values({ userId, tokenHash: hashToken(token), expiresAt });
    return { token, expiresAt };
  }

  async validate(token: string): Promise<SessionUser | null> {
    const [row] = await this.db
      .select({ id: users.id, email: users.email, expiresAt: sessions.expiresAt })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(eq(sessions.tokenHash, hashToken(token)))
      .limit(1);
    if (!row || isExpired(row.expiresAt)) return null;
    return { id: row.id, email: row.email };
  }

  async logout(token: string): Promise<void> {
    await this.db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
  }
}
