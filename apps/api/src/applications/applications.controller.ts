import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import type { AuthedRequest } from '../auth/session.guard';
import { ApplicationsService } from './applications.service';

/** Phase 7: applications + review queue (PRD §5.9, ADR 0008). */
@Controller()
export class ApplicationsController {
  constructor(private readonly apps: ApplicationsService) {}

  @Post('jobs/:id/apply')
  prepare(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.apps.prepare(req.user.id, id);
  }

  @Get('jobs/:id/application')
  forJob(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.apps.forJob(req.user.id, id);
  }

  @Get('applications')
  list(@Req() req: AuthedRequest) {
    return this.apps.list(req.user.id);
  }

  @Get('applications/:id')
  get(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.apps.get(req.user.id, id);
  }

  @Patch('applications/:id')
  patch(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.apps.patch(req.user.id, id, body);
  }

  @Get('applications/:id/events')
  events(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.apps.events(req.user.id, id);
  }

  @Get('review-items')
  queue(@Req() req: AuthedRequest, @Query('status') status?: string) {
    return this.apps.queue(req.user.id, status === 'all');
  }

  @Post('review-items/:id/answer')
  answer(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.apps.answer(req.user.id, id, body);
  }

  @Post('review-items/:id/dismiss')
  dismiss(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.apps.dismiss(req.user.id, id);
  }

  @Post('review-items/:id/start')
  start(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.apps.start(req.user.id, id);
  }
}
