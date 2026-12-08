import type { AppNotification } from '@autoapply/shared';
import Link from 'next/link';

export function NotificationList({ items }: { items: AppNotification[] }) {
  return (
    <ul className="timeline">
      {items.map((n) => (
        <li key={n.id} className={n.readAt ? undefined : 'unread'}>
          {!n.readAt && <span className="sr-only">Unread: </span>}
          {n.link ? <Link href={n.link}>{n.title}</Link> : n.title}
          <span className="stamp">{new Date(n.createdAt).toLocaleString()}</span>
        </li>
      ))}
    </ul>
  );
}
