import type { AppNotification } from '@autoapply/shared';
import Link from 'next/link';

export function NotificationList({ items }: { items: AppNotification[] }) {
  return (
    <ul>
      {items.map((n) => (
        <li key={n.id}>
          {!n.readAt && <b aria-label="unread">● </b>}
          {n.link ? <Link href={n.link}>{n.title}</Link> : n.title} <span className="muted">· {new Date(n.createdAt).toLocaleString()}</span>
        </li>
      ))}
    </ul>
  );
}
