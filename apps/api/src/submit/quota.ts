import { DAILY_LIMIT, QUOTA_TZ } from '@autoapply/shared';

/** Quota day (PRD §5.11): calendar date in Asia/Karachi, as YYYY-MM-DD. */
export function quotaDay(at: Date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: QUOTA_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}

/** Slots held: unverified attempts count too, so a crash or race can never let real submissions pass the limit. */
export function slotsUsed(d: { reserved: number; submitted: number; uncertain: number }) {
  return d.reserved + d.submitted + d.uncertain;
}

export const canReserve = (d: { reserved: number; submitted: number; uncertain: number }, limit = DAILY_LIMIT) => slotsUsed(d) < limit;
