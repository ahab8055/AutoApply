'use client';

import type { Activity } from '@autoapply/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from './api';
import { Icon } from './icons';
import { recentText } from './status';

const POLL_MS = 5000;
const EXT_STALE_MS = 90_000; // extension polls every 30 s

function ago(iso: string, now: number) {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.floor(s / 60)} min ago` : `${Math.floor(s / 3600)} h ago`;
}
export function until(iso: string, now: number) {
  const s = Math.max(0, Math.round((Date.parse(iso) - now) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Activity feed shared by the dashboard strip and the panel: refreshes every 5 s, clock ticks every second (ADR 0016). */
export function useActivity() {
  const [a, setA] = useState<Activity | null>(null);
  const [err, setErr] = useState('');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let live = true;
    const load = () => api<Activity>('/activity').then((x) => live && (setA(x), setErr('')), (e: Error) => live && setErr(e.message));
    load();
    const poll = setInterval(() => document.visibilityState === 'visible' && load(), POLL_MS);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    window.addEventListener('automation-changed', load); // sidebar pause button
    return () => {
      live = false;
      window.removeEventListener('automation-changed', load);
      clearInterval(poll);
      clearInterval(clock);
    };
  }, []);

  const extOk = !!a?.extensionSeenAt && now - Date.parse(a.extensionSeenAt) < EXT_STALE_MS;
  return { a, err, now, extOk, busy: !!a && !a.paused && a.autoSubmit };
}

/** Live view of what automation is doing. */
export function ActivityPanel({ live, recent = Infinity }: { live: ReturnType<typeof useActivity>; recent?: number }) {
  const { a, err, now, extOk, busy } = live;
  if (!a) return <section className="card" aria-busy={!err}><h2>Live activity</h2>{err ? <p className="error">{err}</p> : <><p className="sr-only">Loading…</p><div className="skeleton h-48" /></>}</section>;

  const state = a.paused ? ['Paused', 'warn'] : !a.autoSubmit ? ['Full automation off', 'warn'] : ['Running', 'ok'];

  return (
    <section className="card" aria-labelledby="h-live">
      <header className="mb-3">
        <h2 id="h-live" className="mb-0">Live activity</h2>
        <span className={`badge ${state[1]}`}>
          {busy && <span aria-hidden="true" className="mr-1 inline-block size-2 motion-safe:animate-pulse rounded-full bg-current" />}
          {state[0]}
        </span>
      </header>
      {err && <p className="error">Lost connection, retrying… ({err})</p>}
      <p className="text-sm">
        Chrome extension:{' '}
        {extOk ? <span className="badge ok">connected · checked {ago(a.extensionSeenAt!, now)}</span> : <><span className="badge warn">{a.extensionSeenAt ? `last seen ${ago(a.extensionSeenAt, now)}` : 'not seen yet'}</span> <span className="muted">keep Chrome open with the extension on</span></>}
      </p>

      <div aria-live="polite">
        <h3>Now</h3>
        {a.now.length ? (
          <ul className="list">
            {a.now.map((n, i) => (
              <li key={i} className="justify-start">
                <Icon name="spinner" className="size-4 shrink-0 text-accent motion-safe:animate-spin" />
                {n.jobId ? <Link href={`/jobs/${n.jobId}/form`}>{n.text}</Link> : n.text}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Idle{busy ? ': waiting for the next run.' : '.'}</p>
        )}
      </div>

      {busy && (
        <p className="muted">
          Next check for jobs to prepare in <b>{until(a.pipeline.nextRunAt, now)}</b> · next auto-submit in <b>{until(a.nextSubmitAt, now)}</b>
          {a.pipeline.lastRunAt && <> · last check {ago(a.pipeline.lastRunAt, now)}: {a.pipeline.lastResult}</>}
        </p>
      )}
      <h3>Recent</h3>
      {a.recent.length ? (
        <ul className="timeline">
          {a.recent.slice(0, recent).map((r, i) => (
            <li key={i}>
              <Link href={`/jobs/${r.jobId}/form`}>{recentText(r)}</Link>
              <span className="stamp">{ago(r.at, now)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Nothing yet.</p>
      )}
    </section>
  );
}
