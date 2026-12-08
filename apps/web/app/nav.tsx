'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Fragment, useEffect, useState } from 'react';
import type { AppNotification, AutomationState } from '@autoapply/shared';
import { api } from './api';
import { Icon, type IconName } from './icons';

// Sidebar groups (headings show on wide screens only)
const GROUPS: [string, [href: string, label: string, icon: IconName][]][] = [
  ['Pipeline', [
    ['/', 'Dashboard', 'dashboard'],
    ['/jobs', 'Jobs', 'jobs'],
    ['/review', 'Review', 'review'],
    ['/applications', 'Applications', 'applications'],
  ]],
  ['You', [
    ['/profile', 'Profile', 'profile'],
    ['/resume', 'Resume', 'resume'],
    ['/answers', 'Saved answers', 'answers'],
  ]],
  ['System', [
    ['/automation', 'Automation', 'automation'],
    ['/notifications', 'Notifications', 'notifications'],
    ['/settings', 'Settings', 'settings'],
  ]],
];

const THEMES = ['system', 'light', 'dark'] as const;
type Theme = (typeof THEMES)[number];

export function Nav() {
  const path = usePathname();
  const [unread, setUnread] = useState(0);
  // 'system' on the server and first render; the stored choice is read after mount (layout.tsx already applied it to <html>)
  const [theme, setTheme] = useState<Theme>('system');
  useEffect(() => void api<AppNotification[]>('/notifications').then((l) => setUnread(l.filter((n) => !n.readAt).length), () => {}), [path]);
  // Pause is reachable from every page (invariant 8); other views reload on the 'automation-changed' event
  const [paused, setPaused] = useState<boolean | null>(null);
  const [pauseErr, setPauseErr] = useState(false);
  useEffect(() => {
    const load = () => void api<AutomationState>('/automation').then((s) => setPaused(s.paused), () => {});
    load();
    window.addEventListener('automation-changed', load);
    return () => window.removeEventListener('automation-changed', load);
  }, []);
  const togglePause = () =>
    api<AutomationState>('/automation', { method: 'PATCH', body: JSON.stringify({ paused: !paused }) }).then(
      (s) => {
        setPaused(s.paused);
        setPauseErr(false);
        window.dispatchEvent(new Event('automation-changed'));
      },
      () => setPauseErr(true),
    );
  useEffect(() => {
    const t = document.documentElement.dataset.theme;
    if (t === 'light' || t === 'dark') setTheme(t);
  }, []);

  const next = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
  const cycle = () => {
    setTheme(next);
    if (next === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = next;
    try {
      if (next === 'system') localStorage.removeItem('theme');
      else localStorage.setItem('theme', next);
    } catch {
      // storage blocked: the theme still applies for this page view
    }
  };

  return (
    <nav aria-label="Main">
      <span className="brand">AutoApply</span>
      {GROUPS.map(([heading, links]) => (
        <Fragment key={heading}>
          <span className="nav-head">{heading}</span>
          {links.map(([href, label, icon]) => (
            <Link key={href} href={href} aria-current={path === href || (href !== '/' && path.startsWith(`${href}/`)) ? 'page' : undefined}>
              <Icon name={icon} />
              {label}
              {href === '/notifications' && unread > 0 && path !== href && <span className="badge warn">{unread > 99 ? '99+' : unread}</span>}
            </Link>
          ))}
        </Fragment>
      ))}
      <div className="nav-foot">
        {paused !== null && (
          <button type="button" className={paused || pauseErr ? 'paused' : undefined} onClick={togglePause}>
            <Icon name={paused ? 'play' : 'pause'} />
            <span role={pauseErr ? 'alert' : undefined}>{pauseErr ? 'Failed: try again' : paused ? 'Paused: Resume' : 'Pause automation'}</span>
          </button>
        )}
        <button type="button" onClick={cycle} aria-label={`Theme: ${theme}. Switch to ${next}`}>
          <Icon name={theme} />
          <span className="capitalize">{theme}</span>
        </button>
        <button type="button" onClick={() => api('/auth/logout', { method: 'POST' }).finally(() => (window.location.href = '/login'))}>
          <Icon name="logout" />
          Sign out
        </button>
      </div>
    </nav>
  );
}
