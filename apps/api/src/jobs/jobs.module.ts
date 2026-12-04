import { Module } from '@nestjs/common';
import { ActivityController } from '../applications/activity.controller';
import { ApplicationsController } from '../applications/applications.controller';
import { ApplicationsService } from '../applications/applications.service';
import { PipelineService } from '../applications/pipeline.service';
import { ExtensionController } from '../extension/extension.controller';
import { FormsController } from '../forms/forms.controller';
import { FormsService } from '../forms/forms.service';
import { MatchService } from '../match/match.service';
import { ProfileModule } from '../profile/profile.module';
import { SubmitController } from '../submit/submit.controller';
import { SubmitService } from '../submit/submit.service';
import { TailorService } from '../tailor/tailor.service';
import { JobsController } from './jobs.controller';
import { JobsService } from './jobs.service';

/** Phase 2–8: job ingestion, AI matching, resume tailoring, form detection, review queue, auto apply (PRD §4, §5.3–5.5, §5.8–5.11). */
@Module({
  imports: [ProfileModule],
  controllers: [JobsController, FormsController, ApplicationsController, SubmitController, ExtensionController, ActivityController],
  providers: [JobsService, MatchService, TailorService, FormsService, ApplicationsService, SubmitService, PipelineService],
})
export class JobsModule {}
