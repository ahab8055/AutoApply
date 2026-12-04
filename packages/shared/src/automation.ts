import { z } from 'zod';
import { MANUAL_STATUSES } from './forms';

/** Phase 9 (PRD §5.12–5.14, ADR 0010). */
export type AutomationState = { paused: boolean; autoSubmit: boolean; updatedAt: string };
export const automationPatchSchema = z.object({ paused: z.boolean().optional(), autoSubmit: z.boolean().optional() });

/** One pg-boss job, as shown on /automation. Payload (`data`) never leaves the API: it can hold PII. */
export type AutomationRun = {
  id: string;
  queue: string;
  state: 'created' | 'retry' | 'active' | 'completed' | 'cancelled' | 'failed';
  retryCount: number;
  createdOn: string;
  startedOn: string | null;
  completedOn: string | null;
  output: unknown;
};

export const NOTIFICATION_KINDS = ['strong_match', 'submitted', 'review_required', 'failed', 'limit_reached', 'discovery_failed', 'attention'] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];
export type AppNotification = { id: string; kind: NotificationKind; title: string; link: string | null; readAt: string | null; createdAt: string };
export const notificationsReadSchema = z.object({ ids: z.array(z.string().uuid()).max(500).optional() });

export type AppEventKind = 'prepared' | 'status' | 'submit_started' | 'resolved' | 'note';
export type AppEvent = { id: string; kind: AppEventKind; detail: string; at: string };

export const applicationPatchSchema = z.object({
  status: z.enum(MANUAL_STATUSES).optional(),
  notes: z.string().max(5000).optional(),
});
