import { Inject, Injectable, Logger, UnprocessableEntityException } from '@nestjs/common';
import type { FormDetection, FormField } from '@autoapply/shared';
import { and, eq, isNotNull, sql } from 'drizzle-orm';
import { DB, type Db } from '../db/db';
import { resumeVersions, savedAnswers, tailoredResumes } from '../db/schema';
import { JobsService } from '../jobs/jobs.service';
import { ProfileService } from '../profile/profile.service';
import { atsOf } from './ats';
import { acceptMatches, matchQuestions } from '../llm/match-questions';
import { detectForm, unanswered, type MapAnswer } from './map-fields';

/** Form detection + mapping (PRD §5.8, ADR 0007). Reads only; never submits. */
@Injectable()
export class FormsService {
  private readonly log = new Logger(FormsService.name);

  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly jobs: JobsService,
    private readonly profile: ProfileService,
  ) {}

  async detect(userId: string, id: string): Promise<FormDetection> {
    const job = await this.jobs.get(userId, id);
    const ref = atsOf(job);
    if (!ref) throw new UnprocessableEntityException('Form detection supports Greenhouse and Ashby jobs only');

    const [fields, profile, answers, [tailored], [master]] = await Promise.all([
      ref.fetchForm(),
      this.profile.get(userId),
      this.db.select().from(savedAnswers).where(eq(savedAnswers.userId, userId)),
      this.db.select({ id: tailoredResumes.jobId }).from(tailoredResumes).where(and(eq(tailoredResumes.jobId, id), isNotNull(tailoredResumes.content))),
      this.db.select({ id: resumeVersions.id }).from(resumeVersions).where(eq(resumeVersions.userId, userId)).limit(1),
    ]);
    const ctx = { profile, answers, resume: tailored ? 'tailored_resume' : master ? 'master_resume' : null } as const;
    const first = detectForm(id, fields, ctx);
    const learned = await this.learnAliases(userId, first.fields, answers);
    return learned ? detectForm(id, fields, { ...ctx, answers: await this.db.select().from(savedAnswers).where(eq(savedAnswers.userId, userId)) }) : first;
  }

  /**
   * ADR 0015: questions with no saved answer → ask the LLM once whether a saved question means the same. Confident
   * matches are stored as aliases, so the same wording never costs another call. Any failure = just ask the user.
   */
  private async learnAliases(userId: string, fields: FormField[], answers: MapAnswer[]) {
    const labels = [...new Set(unanswered(fields).map((f) => f.label))];
    if (!labels.length || !answers.length) return 0;
    try {
      const matches = await Promise.race([
        matchQuestions(labels, answers),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timed out')), 45_000)),
      ]);
      const accepted = acceptMatches(matches, labels, new Set(answers.map((a) => a.id)));
      for (const [label, savedId] of accepted) {
        await this.db
          .update(savedAnswers)
          .set({ aliases: sql`array_append(${savedAnswers.aliases}, ${label})` })
          .where(and(eq(savedAnswers.id, savedId), eq(savedAnswers.userId, userId)));
      }
      return accepted.size;
    } catch (e) {
      this.log.warn(`question matching skipped: ${(e as Error).message.slice(0, 200)}`);
      return 0;
    }
  }
}

