'use client';

import type { AppNotification } from '@autoapply/shared';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { Nav } from '../nav';
import { NotificationList } from '../notification-list';

/** PRD §5.13: dashboard notifications. Opening this page marks them read. */
export default function NotificationsPage() {
  const [list, setList] = useState<AppNotification[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    api<AppNotification[]>('/notifications')
      .then((l) => {
        setList(l);
        if (l.some((n) => !n.readAt)) return api('/notifications/read', { method: 'POST', body: '{}' });
      })
      .catch((e: Error) => setErr(e.message));
  }, []);
  return (
    <main>
      <Nav />
      <h1>Notifications</h1>
      {err && <p className="error">{err}</p>}
      <section className="card" aria-label="All notifications">
        {!list && !err && <div className="skeleton h-48" />}
        {list && (list.length ? <NotificationList items={list} /> : <p className="empty">Nothing yet.</p>)}
      </section>
    </main>
  );
}
