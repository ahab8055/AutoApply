import { ConflictException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { verify } from '@node-rs/argon2';
import { and, eq, inArray } from 'drizzle-orm';
import { DB, type Db } from '../db/db';
import * as s from '../db/schema';
import { deleteStoredFile, readStoredFile } from '../resumes/storage';

/** Every table keyed by user_id. New user tables must be added here, or export/delete misses them (test checks the schema). */
export const USER_TABLES = {
  profileSections: s.profileSections,
  resumeVersions: s.resumeVersions,
  savedAnswers: s.savedAnswers,
  jobSources: s.jobSources,
  jobs: s.jobs,
  jobMatches: s.jobMatches,
  tailoredResumes: s.tailoredResumes,
  applications: s.applications,
  reviewItems: s.reviewItems,
  submissionAttempts: s.submissionAttempts,
  submissionDays: s.submissionDays,
  notifications: s.notifications,
} as const;

/** PRD §8.5: data export + deletion. */
@Injectable()
export class AccountService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Everything we hold about the user, with resume files inline. Never the password hash or sessions. */
  async export(userId: string) {
    const [user] = await this.db.select({ email: s.users.email, createdAt: s.users.createdAt }).from(s.users).where(eq(s.users.id, userId));
    const tables = Object.fromEntries(
      await Promise.all(Object.entries(USER_TABLES).map(async ([k, t]) => [k, await this.db.select().from(t).where(eq(t.userId, userId))] as const)),
    ) as { [K in keyof typeof USER_TABLES]: (typeof USER_TABLES)[K]['$inferSelect'][] };
    const appIds = tables.applications.map((a) => a.id);
    const applicationEvents = appIds.length ? await this.db.select().from(s.applicationEvents).where(inArray(s.applicationEvents.applicationId, appIds)) : [];
    const resumeFiles = await Promise.all(
      tables.resumeVersions.map(async (r) => ({ id: r.id, filename: r.filename, base64: await readStoredFile(r.storageKey).then((b) => b.toString('base64'), () => null) })),
    );
    return { exportedAt: new Date().toISOString(), user, ...tables, applicationEvents, resumeFiles };
  }

  /** Irreversible. Password re-check; refused mid-submission so no worker result lands on a deleted row. */
  async delete(userId: string, password: unknown) {
    if (typeof password !== 'string' || !password) throw new UnauthorizedException('Password required');
    const [user] = await this.db.select().from(s.users).where(eq(s.users.id, userId));
    if (!user || !(await verify(user.passwordHash, password))) throw new UnauthorizedException('Wrong password');
    const [busy] = await this.db.select({ id: s.applications.id }).from(s.applications).where(and(eq(s.applications.userId, userId), eq(s.applications.status, 'submitting'))).limit(1);
    if (busy) throw new ConflictException('A submission is in progress; wait for it to finish');
    const files = await this.db.select({ key: s.resumeVersions.storageKey }).from(s.resumeVersions).where(eq(s.resumeVersions.userId, userId));
    await this.db.delete(s.users).where(eq(s.users.id, userId)); // every user table cascades
    // after the rows: a failed unlink leaves an orphan file, never a row pointing at nothing
    await Promise.all(files.map((f) => deleteStoredFile(f.key).catch(() => {})));
    return { deleted: true, files: files.length };
  }
}
