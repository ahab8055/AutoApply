import { z } from 'zod';

/** Recognizable question types (PRD §5.7). `sensitive` ones must never be guessed or used unverified. */
export const QUESTION_KEYS = {
  current_title: { label: 'Current job title', sensitive: false },
  years_experience: { label: 'Years of experience', sensitive: false },
  expected_salary: { label: 'Expected salary', sensitive: false },
  notice_period: { label: 'Notice period', sensitive: false },
  remote_ok: { label: 'Available for remote work', sensitive: false },
  linkedin_url: { label: 'LinkedIn profile', sensitive: false },
  portfolio_url: { label: 'Portfolio URL', sensitive: false },
  work_authorization: { label: 'Authorized to work in country', sensitive: true },
  visa_sponsorship: { label: 'Requires visa sponsorship', sensitive: true },
  legal: { label: 'Legal / criminal record', sensitive: true },
  demographic: { label: 'Demographic (gender, ethnicity, disability, veteran)', sensitive: true },
  other: { label: 'Other', sensitive: false },
} as const;

export type QuestionKey = keyof typeof QUESTION_KEYS;
const questionKey = z.enum(Object.keys(QUESTION_KEYS) as [QuestionKey, ...QuestionKey[]]);

const value = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), value: z.string().max(5000) }),
  z.object({ type: z.literal('boolean'), value: z.boolean() }),
  z.object({ type: z.literal('number'), value: z.number().finite() }),
  z.object({ type: z.literal('date'), value: z.iso.date() }),
  z.object({ type: z.literal('select'), value: z.string().max(500), options: z.array(z.string().max(500)).min(1).max(100) }),
]);

export const savedAnswerInputSchema = z
  .object({
    questionKey,
    question: z.string().trim().min(1).max(1000),
    answer: value,
    verified: z.boolean(),
    sensitive: z.boolean(),
  })
  .refine((a) => a.answer.type !== 'select' || a.answer.options.includes(a.answer.value), {
    message: 'Selected value must be one of the options',
    path: ['answer', 'value'],
  })
  // sensitive question types can't be downgraded by the client
  .transform((a) => ({ ...a, sensitive: a.sensitive || QUESTION_KEYS[a.questionKey].sensitive }));

export type SavedAnswerInput = z.input<typeof savedAnswerInputSchema>;
/** aliases: other wordings of the same question (LLM-matched, ADR 0015) that reuse this answer. */
export type SavedAnswer = z.output<typeof savedAnswerInputSchema> & { id: string; updatedAt: string; aliases: string[] };
