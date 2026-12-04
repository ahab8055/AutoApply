import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { AutomationService } from './automation.service';

/** Phase 9: global pause, auto-submit toggle, run history (PRD §5.14, ADR 0010). */
@Controller('automation')
export class AutomationController {
  constructor(private readonly automation: AutomationService) {}

  @Get()
  state() {
    return this.automation.state();
  }

  @Patch()
  update(@Body() body: unknown) {
    return this.automation.update(body);
  }

  @Get('runs')
  runs(@Query('queue') queue?: string, @Query('state') state?: string) {
    return this.automation.runs(queue || undefined, state || undefined);
  }

  @Post('runs/:queue/:id/retry')
  retry(@Param('queue') queue: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.automation.retry(queue, id);
  }
}
