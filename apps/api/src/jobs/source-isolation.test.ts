import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { after, before, describe, test } from 'node:test';
import gh from './fixtures/greenhouse.json';

try {
  process.loadEnvFile(resolve(__dirname, '../../../../.env'));
} catch {}

// Real service, adapters and dev DB for a temp user; only the network, queue, matcher and profile are stubs.
describe('source isolation (db)', { skip: !process.env.DATABASE_URL && 'DATABASE_URL not set' }, () => {
  let db: import('../db/db').Db;
  let s: typeof import('../db/schema');
  let orm: typeof import('drizzle-orm');
  let close: () => Promise<void>;
  let svc: import('./jobs.service').JobsService;
  const userId = randomUUID();
  const queued: string[] = [];
  const matched: string[] = [];

  before(async () => {
    const { createDb, runMigrations } = await import('../db/db');
    const { JobsService } = await import('./jobs.service');
    s = await import('../db/schema');
    orm = await import('drizzle-orm');
    const c = createDb(process.env.DATABASE_URL!);
    db = c.db;
    close = () => c.pool.end();
    await runMigrations(db);
    await db.insert(s.users).values({ id: userId, email: `isolation-test-${userId}@test.invalid`, passwordHash: 'x' });
    const boss = { send: async (_q: string, d: { sourceId: string }) => (queued.push(d.sourceId), randomUUID()) };
    const match = { enqueue: async (ids: string[]) => void matched.push(...ids) };
    const profile = { get: async () => ({}) };
    svc = new JobsService(db, boss as never, {} as never, match as never, profile as never);
  });

  after(async () => {
    if (!db) return;
    await db.delete(s.users).where(orm.eq(s.users.id, userId));
    await close();
  });

  test('one source timing out does not affect a healthy one or its own existing jobs', async (t) => {
    const [bad, good] = await db
      .insert(s.jobSources)
      .values([
        { userId, kind: 'lever', token: 'slowco' },
        { userId, kind: 'greenhouse', token: 'gitlab' },
      ])
      .returning();
    const ext = randomUUID();
    await db.insert(s.jobs).values({
      userId, source: 'lever', externalId: ext, url: `https://jobs.lever.co/slowco/${ext}`, title: 'Seen earlier', company: 'slowco', description: '', location: '', workMode: 'remote',
      employmentType: '', currency: '', skills: [], experience: '', seniority: '', publishedAt: '', applyUrl: '', dedupeKey: ext,
    });
    const leverJobs = () => db.select().from(s.jobs).where(orm.and(orm.eq(s.jobs.userId, userId), orm.eq(s.jobs.source, 'lever')));
    const existing = await leverJobs();

    // Lever never answers, so only the adapter's own timeout (shortened here) can end the request
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    t.mock.method(AbortSignal, 'timeout', () => timeout(20));
    t.mock.method(globalThis, 'fetch', (url: string, init: RequestInit) =>
      new URL(url).host === 'api.lever.co'
        ? new Promise((_, reject) => init.signal!.addEventListener('abort', () => reject(init.signal!.reason)))
        : Promise.resolve(Response.json({ jobs: [gh.jobs[0]] })),
    );

    await svc.runNow(userId);
    assert.deepEqual([...queued].sort(), [bad.id, good.id].sort(), 'one queue job per source');
    const failed = await svc.runSource(bad.id); // must not throw
    const ok = await svc.runSource(good.id);

    assert.equal(failed?.status, 'failed');
    assert.match(failed?.error ?? '', /timeout/i);
    assert.equal(ok?.status, 'ok');
    assert.equal(ok?.new, 1);

    const saved = await db.select().from(s.jobs).where(orm.and(orm.eq(s.jobs.userId, userId), orm.eq(s.jobs.source, 'greenhouse')));
    assert.deepEqual(saved.map((j) => j.externalId), [String(gh.jobs[0].id)]);
    assert.deepEqual(matched, [saved[0].id], 'healthy job goes on to matching');
    assert.deepEqual(await leverJobs(), existing, 'jobs of the failed source are unchanged');

    const status = Object.fromEntries((await svc.listSources(userId)).map((r) => [r.kind, r.lastStatus]));
    assert.deepEqual(status, { lever: 'failed', greenhouse: 'ok' });
  });
});
