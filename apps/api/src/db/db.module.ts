import { Global, Inject, Module, OnApplicationShutdown } from '@nestjs/common';
import type { Pool } from 'pg';
import { config } from '../config';
import { createDb, DB, runMigrations } from './db';

const POOL = Symbol('POOL');

@Global()
@Module({
  providers: [
    { provide: POOL, useFactory: () => createDb(config.DATABASE_URL) },
    {
      provide: DB,
      inject: [POOL],
      // single instance app: migrating on boot keeps Docker and local in sync
      useFactory: async ({ db }: ReturnType<typeof createDb>) => {
        await runMigrations(db);
        return db;
      },
    },
  ],
  exports: [DB],
})
export class DbModule implements OnApplicationShutdown {
  constructor(@Inject(POOL) private readonly handle: { pool: Pool }) {}
  async onApplicationShutdown() {
    await this.handle.pool.end();
  }
}
