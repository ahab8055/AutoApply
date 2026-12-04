import type { AppEventKind, NotificationKind } from '@autoapply/shared';
import type { Db } from '../db/db';
import { applicationEvents, notifications } from '../db/schema';

type Tx = Db | Parameters<Parameters<Db['transaction']>[0]>[0];

/** Dashboard notification (PRD §5.13). Plain function: callers pass their transaction so it commits with the change. */
export function notify(tx: Tx, userId: string, kind: NotificationKind, title: string, link: string | null = null) {
  return tx.insert(notifications).values({ userId, kind, title: title.slice(0, 300), link });
}

/** Application timeline entry (PRD §5.12). */
export function appEvent(tx: Tx, applicationId: string, kind: AppEventKind, detail: string) {
  return tx.insert(applicationEvents).values({ applicationId, kind, detail: detail.slice(0, 2000) });
}
