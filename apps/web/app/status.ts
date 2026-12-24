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

function statusDetail(detail: string): string {
  const known = (s: string) => Object.hasOwn(LABELS, s);
  const prefix = /^([a-z_]+): /.exec(detail);
  if (prefix && known(prefix[1])) return statusLabel(prefix[1]) + detail.slice(prefix[1].length);

  const change = /^([a-z_]+) → ([a-z_]+)( \(by you\)| \(you applied yourself\))?$/.exec(detail);
  if (!change) return detail;
  const [, from, to, suffix = ''] = change;
  if (!known(to) || (from !== 'new' && !known(from))) return detail;
  return (from === 'new' ? 'New' : statusLabel(from)) + ' → ' + statusLabel(to) + suffix;
}

export function timelineText(e: { kind: string; detail: string }): string {
  return e.kind === 'status' ? statusDetail(e.detail) : e.detail;
}

export function recentText(row: { text: string; statusDetailStart?: number }): string {
  const { text, statusDetailStart: start } = row;
  return start === undefined ? text : text.slice(0, start) + statusDetail(text.slice(start));
}
