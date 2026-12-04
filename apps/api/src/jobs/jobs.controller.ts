import { BadRequestException, NotFoundException, Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res } from '@nestjs/common';
import { jobSourceInputSchema, jobTriageSchema } from '@autoapply/shared';
import type { Response } from 'express';
import type { AuthedRequest } from '../auth/session.guard';
import { MatchService } from '../match/match.service';
import { renderDocx } from '../tailor/render-docx';
import { TailorService } from '../tailor/tailor.service';
import { JobsService } from './jobs.service';

@Controller()
export class JobsController {
  constructor(
    private readonly jobs: JobsService,
    private readonly match: MatchService,
    private readonly tailor: TailorService,
  ) {}

  @Get('jobs')
  list(@Req() req: AuthedRequest, @Query('all') all?: string) {
    return this.jobs.list(req.user.id, all === '1');
  }

  @Post('jobs/import')
  import(@Req() req: AuthedRequest, @Body() body: unknown) {
    return this.jobs.importManual(req.user.id, body);
  }

  @Post('jobs/rescore')
  rescore(@Req() req: AuthedRequest) {
    return this.match.rescoreAll(req.user.id);
  }

  @Get('jobs/:id')
  get(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.jobs.get(req.user.id, id);
  }

  @Patch('jobs/:id')
  triage(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const parsed = jobTriageSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues);
    return this.jobs.setTriage(req.user.id, id, parsed.data.triage);
  }

  @Post('jobs/:id/tailor')
  requestTailor(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.tailor.request(req.user.id, id);
  }

  @Get('jobs/:id/tailored')
  tailored(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.tailor.get(req.user.id, id);
  }

  @Get('jobs/:id/tailored.docx')
  async tailoredDocx(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const t = await this.tailor.get(req.user.id, id);
    // content is only ever written after validation passed; a later failed regenerate keeps it
    if (!t.content) throw new NotFoundException('No tailored resume yet');
    const name = (t.content.name || 'resume').replace(/[^\w-]+/g, '_');
    res.set({
      'content-type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'content-disposition': `attachment; filename="${name}-${id.slice(0, 8)}.docx"`,
    });
    res.send(await renderDocx(t.content));
  }

  @Get('job-sources')
  sources(@Req() req: AuthedRequest) {
    return this.jobs.listSources(req.user.id);
  }

  @Post('job-sources')
  addSource(@Req() req: AuthedRequest, @Body() body: unknown) {
    const parsed = jobSourceInputSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues);
    return this.jobs.addSource(req.user.id, parsed.data);
  }

  @Post('job-sources/run-all')
  runAll(@Req() req: AuthedRequest) {
    return this.jobs.runNow(req.user.id);
  }

  @Post('job-sources/discover-hn')
  discoverHn(@Req() req: AuthedRequest, @Query('months') months?: string) {
    // first run: last 3 threads; bounded so a typo can't fetch years of threads
    const n = Math.min(Math.max(Number(months) || 3, 1), 6);
    return this.jobs.queueHnDiscovery(req.user.id, n);
  }

  @Post('job-sources/:id/run')
  run(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.jobs.runNow(req.user.id, id);
  }

  @Delete('job-sources/:id')
  async remove(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    await this.jobs.removeSource(req.user.id, id);
    return { ok: true };
  }
}
