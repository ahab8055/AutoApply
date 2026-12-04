import { Controller, Get, Inject } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Public } from '../auth/public.decorator';
import { DB, type Db } from '../db/db';

@Controller()
export class SystemController {
  constructor(@Inject(DB) private readonly db: Db) {}

  @Public()
  @Get('health')
  async health() {
    await this.db.execute(sql`select 1`);
    return { ok: true };
  }
}
