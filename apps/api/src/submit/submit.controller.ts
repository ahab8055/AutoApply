import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { AuthedRequest } from '../auth/session.guard';
import { SubmitService } from './submit.service';

/** Phase 8: submit + daily limit (PRD §5.10–5.11, ADR 0009). */
@Controller()
export class SubmitController {
  constructor(private readonly submits: SubmitService) {}

  @Post('applications/:id/submit')
  submit(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.submits.submit(req.user.id, id);
  }

  @Post('jobs/:id/mark-submitted')
  markSubmitted(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.submits.markSubmitted(req.user.id, id);
  }

  @Post('applications/:id/resolve')
  resolve(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.submits.resolve(req.user.id, id, body);
  }

  @Get('applications/:id/attempts')
  attempts(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.submits.attempts(req.user.id, id);
  }

  /** The exact resume file a submission of this job would upload, shown inline for review. */
  @Get('jobs/:id/submit-resume')
  async submitResume(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const r = await this.submits.resume(req.user.id, id);
    res.set({ 'content-type': r.mimeType, 'content-disposition': `inline; filename="${r.filename.replace(/["\\\r\n]/g, '_')}"` });
    res.send(Buffer.from(r.base64, 'base64'));
  }

  @Get('submissions/today')
  today(@Req() req: AuthedRequest) {
    return this.submits.today(req.user.id);
  }
}
