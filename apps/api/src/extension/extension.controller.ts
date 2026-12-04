import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import type { AuthedRequest } from '../auth/session.guard';
import { ApplicationsService } from '../applications/applications.service';
import { PipelineService } from '../applications/pipeline.service';
import { JobsService } from '../jobs/jobs.service';
import { SubmitService } from '../submit/submit.service';

/** Chrome extension API (ADR 0014): the user's own browser fills and submits; the API still owns slots and invariants. */
@Controller('extension')
export class ExtensionController {
  constructor(
    private readonly submits: SubmitService,
    private readonly applications: ApplicationsService,
    private readonly jobs: JobsService,
    private readonly pipeline: PipelineService,
  ) {}

  @Post('next')
  @HttpCode(200)
  async next(@Req() req: AuthedRequest) {
    return { payload: await this.submits.claimNext(req.user.id) };
  }

  @Post('result')
  @HttpCode(200)
  result(@Req() req: AuthedRequest, @Body() body: unknown) {
    return this.submits.report(req.user.id, body);
  }

  @Post('answers')
  @HttpCode(200)
  answers(@Req() req: AuthedRequest, @Body() body: unknown) {
    return this.applications.captureAnswers(req.user.id, body);
  }

  @Post('jobs')
  @HttpCode(200)
  async importJobs(@Req() req: AuthedRequest, @Body() body: unknown) {
    const r = await this.jobs.importFromExtension(req.user.id, body);
    // user just clicked AutoApply: start tailoring now instead of at the next 5-min tick; failures are logged there
    if (r.picked?.supported && !r.picked.application) void this.pipeline.tick(req.user.id).catch(() => {});
    return r;
  }
}
