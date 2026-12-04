import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { AuthModule } from './auth/auth.module';
import { AutomationModule } from './automation/automation.module';
import { config } from './config';
import { REDACT } from './logging';
import { DbModule } from './db/db.module';
import { JobsModule } from './jobs/jobs.module';
import { ProfileModule } from './profile/profile.module';
import { QueueModule } from './queue/queue.module';
import { SystemController } from './system/system.controller';

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: config.LOG_LEVEL,
        redact: REDACT,
      },
    }),
    DbModule,
    QueueModule,
    AutomationModule,
    AuthModule,
    ProfileModule,
    JobsModule,
  ],
  controllers: [SystemController],
})
export class AppModule {}
