import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { isSectionKey, sectionSchemas, type Profile, type ResumeExtraction, type SectionKey } from '@autoapply/shared';
import { and, eq } from 'drizzle-orm';
import { DB, type Db } from '../db/db';
import { profileSections } from '../db/schema';
import { sectionsToApply } from './merge';

@Injectable()
export class ProfileService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async get(userId: string): Promise<Profile> {
    const rows = await this.db.select().from(profileSections).where(eq(profileSections.userId, userId));
    return Object.fromEntries(
      rows.map((r) => [r.section, { data: r.data, verified: r.verified, source: r.source, updatedAt: r.updatedAt.toISOString() }]),
    );
  }

  async update(userId: string, section: string, data: unknown, verified: boolean) {
    if (!isSectionKey(section)) throw new BadRequestException('Unknown section');
    const parsed = sectionSchemas[section].safeParse(data);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues);
    await this.upsert(userId, section, parsed.data, verified, 'manual');
  }

  /** Copies resume extraction into unverified sections only. Returns sections written. */
  async applyExtraction(userId: string, extracted: ResumeExtraction): Promise<SectionKey[]> {
    const verified = await this.db
      .select({ section: profileSections.section })
      .from(profileSections)
      .where(and(eq(profileSections.userId, userId), eq(profileSections.verified, true)));
    const toApply = sectionsToApply(extracted, new Set(verified.map((v) => v.section)));
    for (const [section, data] of toApply) await this.upsert(userId, section, data, false, 'resume');
    return toApply.map(([k]) => k);
  }

  private upsert(userId: string, section: SectionKey, data: unknown, verified: boolean, source: 'manual' | 'resume') {
    const set = { data, verified, source, updatedAt: new Date() };
    return this.db
      .insert(profileSections)
      .values({ userId, section, ...set })
      .onConflictDoUpdate({ target: [profileSections.userId, profileSections.section], set });
  }
}
