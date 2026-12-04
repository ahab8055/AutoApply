import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { QUEUES } from '@autoapply/shared';

try {
  process.loadEnvFile(resolve(__dirname, '../../../../.env'));
} catch {}

// Runs the real candidate query on the dev DB for a temp user; tailor/prepare are stubs that only record calls.
describe('PipelineService (db)', { skip: !process.env.DATABASE_URL && 'DATABASE_URL not set' }, () => {
  let db: import('../db/db').Db;
  let s: typeof import('../db/schema');
  let orm: typeof import('drizzle-orm');
  let close: () => Promise<void>;
  let svc: import('./pipeline.service').PipelineService;
  const userId = randomUUID();
  const calls: string[] = [];
  const kicks: string[] = [];
  const state = { autoSubmit: true, paused: false };
  const ids: Record<string, string> = {};

  async function job(name: string, source: 'greenhouse' | 'ashby' | 'lever', score: number, cls: 'strong' | 'good' | 'low', o: { triage?: 'ignored' | 'apply'; tailor?: 'pending' | 'done'; unscored?: boolean } = {}) {
    const ext = randomUUID();
    const [j] = await db
      .insert(s.jobs)
      .values({
        userId, source, externalId: ext, url: `https://job-boards.greenhouse.io/acme/jobs/${ext}`, title: name, company: 'c', description: '', location: '', workMode: 'remote',
        employmentType: '', currency: '', skills: [], experience: '', seniority: '', publishedAt: '', applyUrl: '', dedupeKey: ext, triage: o.triage ?? 'new',
      })
      .returning({ id: s.jobs.id });
    if (!o.unscored) await db.insert(s.jobMatches).values({ jobId: j.id, userId, status: 'done', score, classification: cls });
    if (o.tailor) await db.insert(s.tailoredResumes).values({ jobId: j.id, userId, status: o.tailor });
    ids[j.id] = name;
  }

  before(async () => {
    const { createDb, runMigrations } = await import('../db/db');
    const { PipelineService } = await import('./pipeline.service');
    s = await import('../db/schema');
    orm = await import('drizzle-orm');
    const c = createDb(process.env.DATABASE_URL!);
    db = c.db;
    close = () => c.pool.end();
    await runMigrations(db);
    await db.insert(s.users).values({ id: userId, email: `pipeline-test-${userId}@test.invalid`, passwordHash: 'x' });
    const automation = { state: async () => state };
    const tailor = { request: async (_u: string, j: string) => void calls.push(`tailor ${ids[j]}`) };
    const apps = { prepare: async (_u: string, j: string) => void calls.push(`prepare ${ids[j]}`) };
    const boss = { send: async (q: string) => void kicks.push(q) };
    svc = new PipelineService(db, boss as never, automation as never, tailor as never, apps as never);
    await job('strong-untailored', 'greenhouse', 95, 'strong');
    await job('good-tailored', 'ashby', 80, 'good', { tailor: 'done' });
    await job('pending', 'greenhouse', 99, 'strong', { tailor: 'pending' });
    await job('ignored', 'greenhouse', 98, 'strong', { triage: 'ignored' });
    await job('lever', 'lever', 97, 'strong');
    await job('low', 'greenhouse', 50, 'low');
    await job('good-untailored', 'ashby', 72, 'good');
  });

  after(async () => {
    await db.delete(s.users).where(orm.eq(s.users.id, userId)); // cascades
    await close();
  });

  test('off or paused → nothing', async () => {
    state.autoSubmit = false;
    assert.deepEqual(await svc.tick(userId), { skipped: 'auto-submit off' });
    state.autoSubmit = true;
    state.paused = true;
    assert.deepEqual(await svc.tick(userId), { skipped: 'paused' });
    state.paused = false;
    assert.deepEqual(calls, []);
  });

  test('best first, 2 actions per tick; skips pending, ignored, unsupported ATS, low; ≤2 tailoring at once', async () => {
    await svc.tick(userId);
    // one tailor already pending → only 1 more may start
    assert.deepEqual(calls, ['tailor strong-untailored', 'prepare good-tailored']);
    assert.deepEqual(kicks, [QUEUES.applicationsAutoSubmit]); // prepared → auto-submit kicked now (ADR 0019)
  });

  test('picked (AutoApply button) jobs go first, even low or not yet scored', async () => {
    calls.length = 0;
    await job('picked-low', 'greenhouse', 5, 'low', { triage: 'apply', tailor: 'done' });
    await job('picked-unscored', 'ashby', 0, 'low', { triage: 'apply', tailor: 'done', unscored: true });
    await svc.tick(userId);
    assert.deepEqual(calls.sort(), ['prepare picked-low', 'prepare picked-unscored']);
    // stub prepare makes no application: take them out so later tests see a clean queue
    await db.update(s.jobs).set({ triage: 'ignored' }).where(orm.inArray(s.jobs.title, ['picked-low', 'picked-unscored']));
  });

  test('review answers round-trip as strings (drizzle jsonb re-parse bug: "0" came back as 0)', async () => {
    const jobId = Object.keys(ids)[0];
    const [app] = await db.insert(s.applications).values({ userId, jobId, status: 'needs_review', fields: [] }).returning({ id: s.applications.id });
    const field = { name: 'q', label: 'Q', type: 'select', required: true, options: [], group: 'question' } as const;
    await db.insert(s.reviewItems).values([
      { userId, applicationId: app.id, fieldName: 'a', field, reason: 't', suggested: '5371152009', answer: '0' },
      { userId, applicationId: app.id, fieldName: 'b', field, reason: 't', suggested: null, answer: ['1', 'x'] },
    ]);
    const rows = await db.select().from(s.reviewItems).where(orm.eq(s.reviewItems.applicationId, app.id)).orderBy(s.reviewItems.fieldName);
    assert.deepEqual(rows.map((r) => [r.suggested, r.answer]), [['5371152009', '0'], [null, ['1', 'x']]]);
    await db.delete(s.applications).where(orm.eq(s.applications.id, app.id));
  });

  test('backlog of prepared applications → waits', async () => {
    for (let i = 0; i < 8; i++) await job(`r${i}`, 'greenhouse', 10, 'low');
    const jobIds = Object.keys(ids).filter((k) => ids[k].startsWith('r'));
    await db.insert(s.applications).values(jobIds.map((jobId) => ({ userId, jobId, status: 'ready' as const, fields: [] })));
    assert.match(String((await svc.tick(userId)).skipped), /8 applications already prepared/);
    calls.length = 0;
    await job('picked-full', 'greenhouse', 5, 'low', { triage: 'apply', tailor: 'done' });
    await svc.tick(userId);
    assert.deepEqual(calls, ['prepare picked-full']); // backlog full: only the picked job moves
  });
});
