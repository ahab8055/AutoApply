'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { AppNotification } from '@autoapply/shared';
import { api } from './api';

const LINKS = [
  ['/', 'Dashboard'],
  ['/profile', 'Profile'],
  ['/resume', 'Resume'],
  ['/answers', 'Saved answers'],
  ['/jobs', 'Jobs'],
  ['/review', 'Review'],
  ['/applications', 'Applications'],
  ['/automation', 'Automation'],
  ['/settings', 'Settings'],
] as const;

export function Nav() {
  const path = usePathname();
  const [unread, setUnread] = useState(0);
  useEffect(() => void api<AppNotification[]>('/notifications').then((l) => setUnread(l.filter((n) => !n.readAt).length), () => {}), [path]);
  return (
    <nav aria-label="Main">
      {LINKS.map(([href, label]) => (
        <Link key={href} href={href} aria-current={path === href || (href !== '/' && path.startsWith(`${href}/`)) ? 'page' : undefined}>{label}</Link>
      ))}
      <Link href="/notifications" aria-current={path === '/notifications' ? 'page' : undefined}>
        Notifications{unread > 0 && path !== '/notifications' && <span className="badge warn"> {unread}</span>}
      </Link>
      <button type="button" className="secondary" onClick={() => api('/auth/logout', { method: 'POST' }).finally(() => (window.location.href = '/login'))}>
        Sign out
      </button>
    </nav>
  );
}
