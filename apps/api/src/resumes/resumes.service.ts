import { BadRequestException, Inject, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { QUEUES, type ResumeExtractPayload, type ResumeVersion } from '@autoapply/shared';
import { and, desc, eq, sql } from 'drizzle-orm';
import { createHash, randomUUID } from 'node:crypto';
import { PgBoss } from 'pg-boss';
import { DB, type Db } from '../db/db';
import { resumeVersions } from '../db/schema';
import { extractResume } from '../llm/extract-resume';
import { ProfileService } from '../profile/profile.service';
import { AutomationService } from '../automation/automation.service';
import { BOSS } from '../queue/queue.module';
import { detectResumeType, extractResumeText, MIME } from './file-type';
import { readStoredFile, storeFile } from './storage';

const summary = {
  id: resumeVersions.id,
  version: resumeVersions.version,
  filename: resumeVersions.filename,
  mimeType: resumeVersions.mimeType,
  sizeBytes: resumeVersions.sizeBytes,
  status: resumeVersions.status,
  error: resumeVersions.error,
  createdAt: resumeVersions.createdAt,
};

@Injectable()
export class ResumesService implements OnModuleInit {
  private readonly log = new Logger(ResumesService.name);

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(BOSS) private readonly boss: PgBoss,
    private readonly automation: AutomationService,
    private readonly profile: ProfileService,
  ) {}

  async onModuleInit() {
    await this.automation.work<ResumeExtractPayload>(QUEUES.resumeExtract, {}, async ([job]) => this.runExtraction(job.data.resumeId));
  }

  async upload(userId: string, file: { buffer: Buffer; originalname: string }): Promise<ResumeVersion> {
    const type = detectResumeType(file.buffer);
    if (!type) throw new BadRequestException('Only PDF and DOCX resumes are supported');
    const text = await extractResumeText(file.buffer, type).catch(() => '');
    if (text.length < 50) throw new BadRequestException('No readable text found. Scanned/image PDFs are not supported.');

    const storageKey = `${randomUUID()}.${type}`;
    await storeFile(storageKey, file.buffer);
    const [row] = await this.db
      .insert(resumeVersions)
      .values({
        userId,
        // unique(user_id, version) rejects a concurrent duplicate instead of silently reusing a number
        version: sql`(select coalesce(max(version), 0) + 1 from resume_versions where user_id = ${userId})`,
        filename: file.originalname.slice(0, 255),
        mimeType: MIME[type],
        sizeBytes: file.buffer.length,
        sha256: createHash('sha256').update(file.buffer).digest('hex'),
        storageKey,
        text,
      })
      .returning(summary);
    await this.enqueue(row.id);
    return this.toDto(row);
  }

  async list(userId: string) {
    const rows = await this.db.select(summary).from(resumeVersions).where(eq(resumeVersions.userId, userId)).orderBy(desc(resumeVersions.version));
    return rows.map((r) => this.toDto(r));
  }

  async get(userId: string, id: string) {
    const [row] = await this.db
      .select({ ...summary, extracted: resumeVersions.extracted })
      .from(resumeVersions)
      .where(and(eq(resumeVersions.id, id), eq(resumeVersions.userId, userId)));
    if (!row) throw new NotFoundException();
    return { ...this.toDto(row), extracted: row.extracted };
  }

  async file(userId: string, id: string) {
    const [row] = await this.db
      .select({ storageKey: resumeVersions.storageKey, filename: resumeVersions.filename, mimeType: resumeVersions.mimeType })
      .from(resumeVersions)
      .where(and(eq(resumeVersions.id, id), eq(resumeVersions.userId, userId)));
    if (!row) throw new NotFoundException();
    return { ...row, buffer: await readStoredFile(row.storageKey) };
  }

  async retry(userId: string, id: string) {
    const rows = await this.db
      .update(resumeVersions)
      .set({ status: 'pending', error: null })
      .where(and(eq(resumeVersions.id, id), eq(resumeVersions.userId, userId), eq(resumeVersions.status, 'failed')))
      .returning({ id: resumeVersions.id });
    if (!rows.length) throw new BadRequestException('Only failed extractions can be retried');
    await this.enqueue(id);
  }

  async apply(userId: string, id: string) {
    const r = await this.get(userId, id);
    if (r.status !== 'done' || !r.extracted) throw new BadRequestException('Extraction not finished');
    return { applied: await this.profile.applyExtraction(userId, r.extracted) };
  }

  private async enqueue(resumeId: string) {
    const jobId = await this.boss.send(QUEUES.resumeExtract, { resumeId } satisfies ResumeExtractPayload);
    if (!jobId) throw new Error('Extraction job not queued');
  }

  private async runExtraction(resumeId: string) {
    const [row] = await this.db.select({ text: resumeVersions.text }).from(resumeVersions).where(eq(resumeVersions.id, resumeId));
    if (!row) return;
    try {
      const extracted = await extractResume(row.text);
      await this.db.update(resumeVersions).set({ status: 'done', extracted, error: null }).where(eq(resumeVersions.id, resumeId));
    } catch (e) {
      // no automatic retry: each attempt costs an LLM call; user retries from the UI
      const error = e instanceof Error ? e.message : String(e);
      this.log.warn(`resume ${resumeId} extraction failed: ${error}`);
      await this.db.update(resumeVersions).set({ status: 'failed', error: error.slice(0, 500) }).where(eq(resumeVersions.id, resumeId));
    }
  }

  private toDto(r: { createdAt: Date } & Omit<ResumeVersion, 'createdAt'>): ResumeVersion {
    return { ...r, createdAt: r.createdAt.toISOString() };
  }
}
