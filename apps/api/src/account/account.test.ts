import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, describe, test } from 'node:test';

try {
  process.loadEnvFile(resolve(__dirname, '../../../../.env'));
} catch {}
// files go to a throwaway dir, never the real storage
process.env.STORAGE_DIR = mkdtempSync(join(tmpdir(), 'aa-account-'));

test('every user-owned table is covered by export/delete', async () => {
  const s = await import('../db/schema');
  const { USER_TABLES } = await import('./account.service');
  const covered = new Set<unknown>(Object.values(USER_TABLES));
  for (const [name, t] of Object.entries(s)) {
    if (name === 'sessions' || !t || typeof t !== 'object' || !('userId' in t)) continue;
    assert.ok(covered.has(t), `${name} has user_id but is not in USER_TABLES`);
  }
});

describe('AccountService (db)', { skip: !process.env.DATABASE_URL && 'DATABASE_URL not set' }, () => {
  const userId = randomUUID();
  const key = `${randomUUID()}.pdf`;
  let db: import('../db/db').Db;
  let close: () => Promise<void>;
  let svc: import('./account.service').AccountService;
  let s: typeof import('../db/schema');

  before(async () => {
    const { createDb, runMigrations } = await import('../db/db');
    const { AccountService } = await import('./account.service');
    const { storeFile } = await import('../resumes/storage');
    const { hash } = await import('@node-rs/argon2');
    s = await import('../db/schema');
    const c = createDb(process.env.DATABASE_URL!);
    db = c.db;
    close = () => c.pool.end();
    await runMigrations(db);
    svc = new AccountService(db);
    await db.insert(s.users).values({ id: userId, email: `account-test-${userId}@test.invalid`, passwordHash: await hash('pw-123') });
    await storeFile(key, Buffer.from('%PDF fake'));
    await db.insert(s.resumeVersions).values({ userId, version: 1, filename: 'cv.pdf', mimeType: 'application/pdf', storageKey: key, sha256: 'x', sizeBytes: 9, text: '' });
    await db.insert(s.notifications).values({ userId, kind: 'submitted', title: 'secret-title' });
  });

  after(async () => {
    await db.delete(s.users).where((await import('drizzle-orm')).eq(s.users.id, userId));
    await close();
  });

  test('export: user data + file inline, never the password hash', async () => {
    const out = await svc.export(userId);
    const text = JSON.stringify(out);
    assert.equal(out.notifications.length, 1);
    assert.equal(out.resumeFiles[0].base64, Buffer.from('%PDF fake').toString('base64'));
    assert.doesNotMatch(text, /argon2|passwordHash|password_hash/);
  });

  test('delete: wrong password refused; right password removes rows and files', async () => {
    await assert.rejects(svc.delete(userId, 'nope'), /Wrong password/);
    const r = await svc.delete(userId, 'pw-123');
    assert.equal(r.files, 1);
    const { eq } = await import('drizzle-orm');
    assert.equal((await db.select().from(s.users).where(eq(s.users.id, userId))).length, 0);
    assert.equal((await db.select().from(s.notifications).where(eq(s.notifications.userId, userId))).length, 0);
    assert.equal(existsSync(join(process.env.STORAGE_DIR!, key)), false);
  });
});
