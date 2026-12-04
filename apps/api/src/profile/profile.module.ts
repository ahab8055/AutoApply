import { Module } from '@nestjs/common';
import { AnswersController } from '../answers/answers.controller';
import { ResumesController } from '../resumes/resumes.controller';
import { ResumesService } from '../resumes/resumes.service';
import { ProfileController } from './profile.controller';
import { ProfileService } from './profile.service';

/** Phase 1: everything the user tells us about themselves (PRD §5.2, §5.3, §5.7). */
@Module({
  controllers: [ProfileController, ResumesController, AnswersController],
  providers: [ProfileService, ResumesService],
  exports: [ProfileService],
})
export class ProfileModule {}
