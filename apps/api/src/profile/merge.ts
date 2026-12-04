import { SECTION_KEYS, type ResumeExtraction, type SectionKey } from '@autoapply/shared';

/**
 * Sections from a resume extraction that may be written to the profile.
 * Verified sections are the user's confirmed truth and are never overwritten.
 */
export function sectionsToApply(
  extracted: ResumeExtraction,
  verified: ReadonlySet<SectionKey>,
): Array<[SectionKey, unknown]> {
  return SECTION_KEYS.filter((k) => k in extracted && !verified.has(k)).map((k) => [
    k,
    extracted[k as keyof ResumeExtraction],
  ]);
}
