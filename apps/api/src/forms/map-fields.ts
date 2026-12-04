import { FIELD_STATES, QUESTION_KEYS, type DetectedField, type FieldState, type FormDetection, type FormField, type Profile, type QuestionKey, type SavedAnswer, type SectionData, type SectionKey } from '@autoapply/shared';

export type MapAnswer = Pick<SavedAnswer, 'id' | 'questionKey' | 'question' | 'answer' | 'verified' | 'sensitive' | 'aliases'>;
export type MapContext = { profile: Profile; answers: MapAnswer[]; resume: 'tailored_resume' | 'master_resume' | null };

export const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// Only used to flag sensitivity and to *suggest* a similar saved answer — never to auto-fill (PRD §5.8).
const KEY_PATTERNS: [QuestionKey, RegExp][] = [
  ['demographic', /\b(gender|race|ethnic|veteran|disabilit|pronoun|sexual orientation|hispanic|latino)/],
  ['legal', /\b(criminal|convict|felony)/],
  ['visa_sponsorship', /\bsponsor/],
  ['work_authorization', /\b(authori[sz]ed|eligible|legally able|right) to work\b|\bwork permit\b/],
  ['expected_salary', /\b(salary|compensation)\b/],
  ['notice_period', /\bnotice period\b|\bwhen can you start\b|\bstart date\b/],
  ['years_experience', /\byears\b.*\bexperience\b/],
  ['remote_ok', /\bremote/],
];

export function guessKey(label: string): QuestionKey | null {
  const l = label.toLowerCase();
  return KEY_PATTERNS.find(([, re]) => re.test(l))?.[0] ?? null;
}

/** Saved answer → value in this field's format, or null if it doesn't fit (e.g. no matching option). */
export function fitAnswer(answer: MapAnswer['answer'], f: DetectedField): string | string[] | null {
  const text = answer.type === 'boolean' ? (answer.value ? 'Yes' : 'No') : String(answer.value);
  if (f.type === 'text' || f.type === 'textarea') return text;
  if (f.type !== 'select' && f.type !== 'multiselect') return null;
  const opt = f.options.find((o) => norm(o.label) === norm(text));
  if (!opt) return null;
  return f.type === 'multiselect' ? [opt.value] : opt.value;
}

function section<K extends SectionKey>(p: Profile, k: K) {
  const s = p[k];
  return s ? { data: s.data as SectionData<K>, verified: s.verified } : null;
}

/** Profile-backed fields: [value, source, verified] or undefined when the field isn't a profile field. */
function fromProfile(f: DetectedField, ctx: MapContext): [string, string, boolean] | undefined {
  if (f.name === 'resume') return ctx.resume ? [ctx.resume, ctx.resume, true] : ['', 'master_resume', true];
  if (f.type !== 'text' && f.type !== 'textarea') return;
  const personal = section(ctx.profile, 'personal');
  const p = personal?.data;
  const pv = personal?.verified ?? false;
  const [first, ...rest] = (p?.fullName ?? '').trim().split(/\s+/);
  switch (f.name) {
    case 'first_name':
      return [rest.length ? first : '', 'personal.fullName', pv];
    case 'last_name':
      return [rest.join(' '), 'personal.fullName', pv];
    case 'full_name':
      return [p?.fullName?.trim() ?? '', 'personal.fullName', pv];
    case 'email':
    case 'phone':
      return [p?.[f.name] ?? '', `personal.${f.name}`, pv];
    case 'location':
      return [[p?.city, p?.country].filter(Boolean).join(', '), 'personal.city', pv];
  }
  const l = f.label.toLowerCase();
  const links = section(ctx.profile, 'links');
  const link = (k: keyof SectionData<'links'>): [string, string, boolean] => [links?.data[k] ?? '', `links.${k}`, links?.verified ?? false];
  // Ashby custom fields carry ids, not names: phone is recognised by label
  if (/^(mobile |cell )?phone( number)?\b/.test(l)) return [p?.phone ?? '', 'personal.phone', pv];
  if (/linkedin/.test(l)) return link('linkedin');
  if (/github/.test(l)) return link('github');
  if (/portfolio/.test(l)) return link('portfolio');
  if (/^(personal )?web ?site\b/.test(l)) return link('website');
  const exp = section(ctx.profile, 'experience');
  const current = exp?.data.items.find((i) => i.current);
  if (/^current (job )?title\b/.test(l)) return [current?.title ?? '', 'experience.title', exp?.verified ?? false];
  if (/^current (employer|company)\b/.test(l)) return [current?.company ?? '', 'experience.company', exp?.verified ?? false];
}

export function savedFor(label: string, answers: MapAnswer[]) {
  const l = norm(label);
  return answers.find((a) => norm(a.question) === l) ?? answers.find((a) => a.aliases.some((x) => norm(x) === l));
}

export function mapField(f: DetectedField, ctx: MapContext): FormField {
  const out = (state: FieldState, value: FormField['value'], source: string | null, confidence: number, reason: string): FormField => ({
    ...f,
    state,
    value,
    source,
    confidence,
    reason,
  });
  if (f.type === 'hidden') return out('unsupported', null, null, 0, 'Set by the form itself');
  if (f.type === 'unknown') return out('unsupported', null, null, 0, 'Unknown field type');
  if (f.name === 'cover_letter') return out('missing', null, null, 0, 'No cover letter generated');

  const key = guessKey(f.label);
  // same wording, or a wording the LLM matched to it once and stored as alias (ADR 0015)
  const saved = savedFor(f.label, ctx.answers);
  const sensitive = f.group === 'compliance' || f.group === 'demographic' || (key !== null && QUESTION_KEYS[key].sensitive) || !!saved?.sensitive;

  // Invariant 4: a sensitive answer is filled only once the user has confirmed it (ADR 0015: confirm once, then reuse)
  if (sensitive) {
    const v = saved ? fitAnswer(saved.answer, f) : null;
    if (saved?.verified && v !== null) return out('fillable', v, `answer:${saved.id}`, 0.95, 'Your confirmed answer to this question');
    if (!f.required) return out('missing', null, null, 0, 'Voluntary sensitive question: left blank');
    return out('review', v, saved ? `answer:${saved.id}` : null, saved ? 0.5 : 0, 'Sensitive question: confirm once, reused after');
  }

  const prof = fromProfile(f, ctx);
  if (prof) {
    const [value, source, verified] = prof;
    if (!value) return out('missing', null, source, 0, f.type === 'file' ? 'Upload a resume first' : `Add ${source} to your profile`);
    if (!verified) return out('review', value, source, 0.6, 'Profile section not verified');
    return out('fillable', value, source, 0.9, 'From profile');
  }

  if (saved) {
    const v = fitAnswer(saved.answer, f);
    const src = `answer:${saved.id}`;
    if (v === null) return out('review', null, src, 0.3, "Saved answer doesn't fit this field's options");
    if (!saved.verified) return out('review', v, src, 0.6, 'Saved answer not verified');
    return out('fillable', v, src, 0.95, norm(saved.question) === norm(f.label) ? 'Saved answer, same question' : `Saved answer to "${saved.question}" (same meaning)`);
  }

  const similar = key ? ctx.answers.find((a) => a.questionKey === key) : undefined;
  if (similar) {
    return out('review', fitAnswer(similar.answer, f), `answer:${similar.id}`, 0.4, `Similar to saved "${similar.question}": wording differs, confirm`);
  }
  return out('missing', null, null, 0, 'No saved answer for this question');
}

export function detectForm(jobId: string, fields: DetectedField[], ctx: MapContext): FormDetection {
  const mapped = fields.map((f) => mapField(f, ctx));
  const counts = Object.fromEntries(FIELD_STATES.map((s) => [s, 0])) as Record<FieldState, number>;
  for (const m of mapped) counts[m.state]++;
  // hidden inputs are filled by the form's own widgets (e.g. location lat/long)
  const blocking = mapped.filter((m) => m.required && m.state !== 'fillable' && m.type !== 'hidden').length;
  return { jobId, fields: mapped, counts, blocking };
}

/** Questions the mapping couldn't answer from the profile or a same-wording saved answer. */
export function unanswered(fields: FormField[]) {
  return fields.filter(
    (f) => f.state !== 'fillable' && ['text', 'textarea', 'select'].includes(f.type) && f.name !== 'cover_letter' && (f.source === null || f.reason.startsWith('Similar to saved')),
  );
}
