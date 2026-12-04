import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { canReserve, quotaDay } from './quota';

test('quota day is the Asia/Karachi date (UTC+5)', () => {
  assert.equal(quotaDay(new Date('2026-11-25T18:59:59Z')), '2026-11-25');
  assert.equal(quotaDay(new Date('2026-11-25T19:00:00Z')), '2026-11-26');
});

test('unverified attempts hold slots', () => {
  assert.equal(canReserve({ reserved: 0, submitted: 14, uncertain: 0 }), true);
  assert.equal(canReserve({ reserved: 1, submitted: 13, uncertain: 1 }), false);
});

// Exit criteria (Project Plan Phase 8) against the real DB. Skipped when no DATABASE_URL.
try {
  process.loadEnvFile(resolve(__dirname, '../../../../.env'));
} catch {}

describe('SubmitService (db)', { skip: !process.env.DATABASE_URL && 'DATABASE_URL not set' }, () => {
  type Svc = import('./submit.service').SubmitService;
  let svc: Svc;
  let close: () => Promise<void>;
  let s: typeof import('../db/schema');
  let db: import('../db/db').Db;
  let orm: typeof import('drizzle-orm');
  const userId = randomUUID();
  const sent: { attemptId: string }[] = [];
  let kicks = 0; // auto-submit kicks after a result (ADR 0019)
  let automation: { paused: boolean; isPaused: () => Promise<boolean> };

  before(async () => {
    const { createDb, runMigrations } = await import('../db/db');
    const { SubmitService } = await import('./submit.service');
    s = await import('../db/schema');
    orm = await import('drizzle-orm');
    const c = createDb(process.env.DATABASE_URL!);
    db = c.db;
    close = () => c.pool.end();
    await runMigrations(db);
    const boss = { send: async (q: string, p: { attemptId: string }) => (q === 'applications.auto-submit' ? kicks++ : sent.push(p), 'id') };
    automation = { paused: false, isPaused: async () => automation.paused };
    svc = new SubmitService(db, boss as never, automation as never);
    // no resume file in the test DB
    (svc as unknown as { resume: () => Promise<unknown> }).resume = async () => ({ filename: 'r.docx', mimeType: 'x', base64: '' });
    await db.insert(s.users).values({ id: userId, email: `submit-test-${userId}@test.invalid`, passwordHash: 'x' });
  });

  after(async () => {
    await db.delete(s.users).where(orm.eq(s.users.id, userId)); // cascades
    await close();
  });

  async function readyApps(n: number) {
    const ids: string[] = [];
    for (let i = 0; i < n; i++) {
      const ext = randomUUID();
      const [job] = await db
        .insert(s.jobs)
        .values({
          userId, source: 'greenhouse', externalId: ext, url: `https://job-boards.greenhouse.io/acme/jobs/${1000 + i}`, title: 't', company: 'c',
          description: '', location: '', workMode: 'remote', employmentType: '', currency: '', skills: [], experience: '', seniority: '', publishedAt: '',
          applyUrl: '', dedupeKey: ext,
        })
        .returning({ id: s.jobs.id });
      const [app] = await db.insert(s.applications).values({ userId, jobId: job.id, status: 'ready', fields: [] }).returning({ id: s.applications.id });
      ids.push(app.id);
    }
    return ids;
  }

  const day = async () => (await db.select().from(s.submissionDays).where(orm.eq(s.submissionDays.userId, userId)))[0];
  const status = async (id: string) => (await db.select().from(s.applications).where(orm.eq(s.applications.id, id)))[0].status;

  test('20 concurrent submits → exactly 15 reserved, rest refused', async () => {
    const ids = await readyApps(20);
    const results = await Promise.allSettled(ids.map((id) => svc.submit(userId, id)));
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 15);
    for (const r of results) if (r.status === 'rejected') assert.match(String(r.reason), /Daily limit/);
    assert.equal((await day()).reserved, 15);
  });

  test('results: verified counts, needs_user releases, uncertain keeps slot; duplicates ignored', async () => {
    const [a, b, c] = sent;
    await svc.onResult({ attemptId: a.attemptId, outcome: 'verified', detail: 'ok', confirmation: 'Thank you' });
    await svc.onResult({ attemptId: a.attemptId, outcome: 'verified', detail: 'ok', confirmation: 'Thank you' });
    await svc.onResult({ attemptId: b.attemptId, outcome: 'needs_user', detail: 'captcha', confirmation: null });
    assert.ok(kicks > 0, 'result kicks auto-submit');
    await svc.onResult({ attemptId: c.attemptId, outcome: 'uncertain', detail: 'no confirmation', confirmation: null });
    assert.deepEqual(await day().then(({ reserved, submitted, uncertain }) => ({ reserved, submitted, uncertain })), { reserved: 12, submitted: 1, uncertain: 1 });

    // one slot free again (b released) → a 16th distinct app can go, then the limit holds
    const [x, y] = await readyApps(2);
    await svc.submit(userId, x);
    await assert.rejects(svc.submit(userId, y), /Daily limit/);
  });

  test('no double submit: submitted / submitting apps are refused', async () => {
    const att = await db.select().from(s.submissionAttempts).where(orm.eq(s.submissionAttempts.id, sent[0].attemptId));
    assert.equal(await status(att[0].applicationId), 'submitted');
    await assert.rejects(svc.submit(userId, att[0].applicationId), /submitted, not ready/);
    const att1 = await db.select().from(s.submissionAttempts).where(orm.eq(s.submissionAttempts.id, sent[3].attemptId));
    await assert.rejects(svc.submit(userId, att1[0].applicationId), /submitting, not ready/);
  });

  test('resolve uncertain as not submitted releases the slot', async () => {
    const [att] = await db.select().from(s.submissionAttempts).where(orm.eq(s.submissionAttempts.id, sent[2].attemptId));
    assert.equal(await status(att.applicationId), 'uncertain');
    await svc.resolve(userId, att.applicationId, { submitted: false });
    assert.equal(await status(att.applicationId), 'ready');
    assert.equal((await day()).uncertain, 0);
  });

  test('paused → submit refused before any slot is touched', async () => {
    const [x] = await readyApps(1);
    automation.paused = true;
    await assert.rejects(svc.submit(userId, x), /paused/);
    automation.paused = false;
  });

  test('sweep turns stale attempts uncertain and keeps the slot', async () => {
    const before = await day();
    const n = await svc.sweep(new Date(Date.now() + 61 * 60_000));
    assert.equal(n, before.reserved);
    const d = await day();
    assert.equal(d.reserved, 0);
    assert.equal(d.uncertain, before.uncertain + before.reserved);
  });

  test('mark submitted: works with or without an application, never while in flight, uses no slot', async () => {
    const mk = async () => {
      const ext = randomUUID();
      const [job] = await db
        .insert(s.jobs)
        .values({
          userId, source: 'greenhouse', externalId: ext, url: `https://job-boards.greenhouse.io/acme/jobs/${ext}`, title: 't', company: 'c',
          description: '', location: '', workMode: 'remote', employmentType: '', currency: '', skills: [], experience: '', seniority: '', publishedAt: '',
          applyUrl: '', dedupeKey: ext,
        })
        .returning({ id: s.jobs.id });
      return job.id;
    };
    const appOf = async (jobId: string) => (await db.select().from(s.applications).where(orm.eq(s.applications.jobId, jobId)))[0];
    const before = await day();

    const fresh = await mk();
    await svc.markSubmitted(userId, fresh);
    assert.equal((await appOf(fresh)).status, 'submitted');

    const ready = await mk();
    await db.insert(s.applications).values({ userId, jobId: ready, status: 'ready', fields: [] });
    await svc.markSubmitted(userId, ready);
    assert.equal((await appOf(ready)).status, 'submitted');

    const busy = await mk();
    await db.insert(s.applications).values({ userId, jobId: busy, status: 'submitting', fields: [] });
    await assert.rejects(svc.markSubmitted(userId, busy), /submitting/);
    await assert.rejects(svc.markSubmitted(randomUUID(), fresh), /Not Found/);

    assert.deepEqual(await day(), before);
  });
});
