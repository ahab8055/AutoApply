import { Controller, Get, Inject, NotFoundException, Param, ParseUUIDPipe, Post, ServiceUnavailableException } from '@nestjs/common';
import { QUEUES, type SystemPingPayload } from '@autoapply/shared';
import { sql } from 'drizzle-orm';
import { PgBoss } from 'pg-boss';
import { Public } from '../auth/public.decorator';
import { DB, type Db } from '../db/db';
import { BOSS } from '../queue/queue.module';

@Controller()
export class SystemController {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(BOSS) private readonly boss: PgBoss,
  ) {}

  @Public()
  @Get('health')
  async health() {
    await this.db.execute(sql`select 1`);
    return { ok: true };
  }

  /** Phase 0 smoke test: api enqueues, worker handles, dashboard polls result. */
  @Post('system/ping')
  async ping() {
    const payload: SystemPingPayload = { requestedAt: new Date().toISOString() };
    const jobId = await this.boss.send(QUEUES.systemPing, payload);
    if (!jobId) throw new ServiceUnavailableException('Job not queued');
    return { jobId };
  }

  @Get('system/ping/:id')
  async pingStatus(@Param('id', ParseUUIDPipe) id: string) {
    const job = await this.boss.getJobById(QUEUES.systemPing, id);
    if (!job) throw new NotFoundException();
    return { state: job.state, output: job.output ?? null };
  }
}
