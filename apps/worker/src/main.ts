// Host process for queue jobs that don't belong in the API. Submissions moved to the Chrome extension (ADR 0014).
import { hostname } from 'node:os';
import { resolve } from 'node:path';
import { QUEUE_OPTIONS, QUEUES, type SystemPingPayload, type SystemPingResult } from '@autoapply/shared';
import { PgBoss } from 'pg-boss';

try {
  process.loadEnvFile(resolve(__dirname, '../../../.env'));
} catch {}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL not set');

async function main() {
  const boss = new PgBoss(databaseUrl!);
  boss.on('error', (err) => console.error('[pg-boss]', err));
  await boss.start();
  for (const name of Object.values(QUEUES)) await boss.createQueue(name, QUEUE_OPTIONS[name]);

  await boss.work<SystemPingPayload, SystemPingResult>(QUEUES.systemPing, async ([job]) => {
    console.log(`[worker] ping ${job.id} requested ${job.data.requestedAt}`);
    return { pong: true, handledAt: new Date().toISOString(), worker: hostname() };
  });
  // submissions run in the Chrome extension now (ADR 0014): a Playwright-driven browser got flagged as spam
  console.log('[worker] listening on', Object.values(QUEUES).join(', '));

  const shutdown = async () => {
    await boss.stop({ graceful: true });
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
