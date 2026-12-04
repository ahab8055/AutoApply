import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { QUEUES } from '@autoapply/shared';
import { canSetManual } from '../applications/review';

test('manual statuses: outcomes only after submit; withdraw also before sending; never mid-flight', () => {
  assert.equal(canSetManual('submitted', 'interview'), true);
  assert.equal(canSetManual('interview', 'rejected'), true);
  assert.equal(canSetManual('ready', 'withdrawn'), true);
  assert.equal(canSetManual('ready', 'interview'), false);
  assert.equal(canSetManual('submitting', 'withdrawn'), false);
  assert.equal(canSetManual('uncertain', 'rejected'), false);
});

try {
  process.loadEnvFile(resolve(__dirname, '../../../../.env'));
} catch {}

// Exit criterion (Project Plan Phase 9): pause stops all workers within one job cycle. Real pg-boss, throwaway queue.
describe('AutomationService pause (pg-boss)', { skip: !process.env.DATABASE_URL && 'DATABASE_URL not set' }, () => {
  const queue = `test.pause-${randomUUID()}`;
  let boss: import('pg-boss').PgBoss;
  let svc: import('./automation.service').AutomationService;
  // in-memory state: the test must not flip the real global switch
  const st = { paused: false, autoSubmit: false };

  before(async () => {
    const { PgBoss } = await import('pg-boss');
    const { AutomationService } = await import('./automation.service');
    boss = new PgBoss(process.env.DATABASE_URL!);
    boss.on('error', () => {});
    await boss.start();
    await boss.createQueue(queue);
    const db = { update: () => ({ set: (v: Partial<typeof st>) => ({ where: async () => void Object.assign(st, v) }) }) };
    svc = new AutomationService(db as never, boss);
    svc.state = async () => ({ ...st, updatedAt: new Date().toISOString() });
  });

  after(async () => {
    await boss.deleteQueue(queue);
    await boss.stop({ graceful: false });
  });

  test('running job finishes, queued jobs wait, resume drains them', async () => {
    const done: number[] = [];
    let started = 0;
    await svc.work<{ n: number }>(queue, { pollingIntervalSeconds: 0.5, batchSize: 1 }, async ([job]) => {
      started++;
      await new Promise((r) => setTimeout(r, 1500));
      done.push(job.data.n);
    });
    for (const n of [1, 2, 3]) await boss.send(queue, { n });
    while (!started) await new Promise((r) => setTimeout(r, 100));

    await svc.update({ paused: true });
    await new Promise((r) => setTimeout(r, 4000)); // > 2 job durations
    assert.equal(done.length, 1, 'only the in-flight job ran');
    assert.equal(started, 1);

    await svc.update({ paused: false });
    for (let i = 0; i < 100 && done.length < 3; i++) await new Promise((r) => setTimeout(r, 200));
    assert.deepEqual([...done].sort(), [1, 2, 3]);
  });

  test('submissions are never offered for retry', async () => {
    await assert.rejects(svc.retry(QUEUES.applicationSubmit, randomUUID()), /never retried/);
  });
});
