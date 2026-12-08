// Display wording and badge tone per application status; stored states are unchanged (ADR 0023)
const LABELS: Record<string, string> = {
  needs_review: 'Answer questions',
  ready: 'Ready to submit',
  submitting: 'Submitting now',
  submitted: 'Submitted',
  uncertain: 'Unconfirmed',
  needs_user: 'Stopped: needs you',
  interview: 'Interview',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};
export const statusLabel = (s: string) => LABELS[s] ?? s.replace('_', ' ');
export const statusTone = (s: string) => (['ready', 'submitted', 'interview'].includes(s) ? 'ok' : ['needs_review', 'submitting', 'uncertain', 'needs_user'].includes(s) ? 'warn' : '');
