import { Global, Module } from '@nestjs/common';
import { NotificationsController } from '../notifications/notifications.controller';
import { AutomationController } from './automation.controller';
import { AutomationService } from './automation.service';

@Global()
@Module({
  controllers: [AutomationController, NotificationsController],
  providers: [AutomationService],
  exports: [AutomationService],
})
export class AutomationModule {}
