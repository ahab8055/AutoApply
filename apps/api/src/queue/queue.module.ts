import { Global, Inject, Logger, Module, OnApplicationShutdown } from '@nestjs/common';
import { QUEUE_OPTIONS, QUEUES } from '@autoapply/shared';
import { PgBoss } from 'pg-boss';
import { config } from '../config';

export const BOSS = Symbol('BOSS');

@Global()
@Module({
  providers: [
    {
      provide: BOSS,
      useFactory: async () => {
        const boss = new PgBoss(config.DATABASE_URL);
        boss.on('error', (err) => new Logger('pg-boss').error(err));
        await boss.start();
        for (const name of Object.values(QUEUES)) await boss.createQueue(name, QUEUE_OPTIONS[name]);
        return boss;
      },
    },
  ],
  exports: [BOSS],
})
export class QueueModule implements OnApplicationShutdown {
  constructor(@Inject(BOSS) private readonly boss: PgBoss) {}
  async onApplicationShutdown() {
    await this.boss.stop({ graceful: true });
  }
}
