import { Controller, Get, Param, ParseUUIDPipe, Req } from '@nestjs/common';
import type { AuthedRequest } from '../auth/session.guard';
import { FormsService } from './forms.service';

/** Phase 6: dry-run form detection (PRD §5.8, ADR 0007). */
@Controller()
export class FormsController {
  constructor(private readonly forms: FormsService) {}

  @Get('jobs/:id/form')
  form(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.forms.detect(req.user.id, id);
  }
}
