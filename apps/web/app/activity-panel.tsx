'use client';

import type { Activity } from '@autoapply/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from './api';

const POLL_MS = 5000;
const EXT_STALE_MS = 90_000; // extension polls every 30 s

function ago(iso: string, now: number) {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.floor(s / 60)} min ago` : `${Math.floor(s / 3600)} h ago`;
}
function until(iso: string, now: number) {
  const s = Math.max(0, Math.round((Date.parse(iso) - now) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Live view of what automation is doing: refreshes every 5 s, countdowns tick every second (ADR 0016). */
export function ActivityPanel() {
  const [a, setA] = useState<Activity | null>(null);
  const [err, setErr] = useState('');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let live = true;
    const load = () => api<Activity>('/activity').then((x) => live && (setA(x), setErr('')), (e: Error) => live && setErr(e.message));
    load();
    const poll = setInterval(() => document.visibilityState === 'visible' && load(), POLL_MS);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      live = false;
      clearInterval(poll);
      clearInterval(clock);
    };
  }, []);

  if (!a) return <section className="card"><h2>Live activity</h2><p className="muted">{err || 'Loading…'}</p></section>;

  const extOk = !!a.extensionSeenAt && now - Date.parse(a.extensionSeenAt) < EXT_STALE_MS;
  const state = a.paused ? ['Paused', 'warn'] : !a.autoSubmit ? ['Full automation off', 'warn'] : ['Running', 'ok'];
  const busy = !a.paused && a.autoSubmit;

  return (
    <section className="card" aria-labelledby="h-live">
      <h2 id="h-live">
        Live activity{' '}
        <span className={`badge ${state[1]}`}>
          {busy && <span aria-hidden="true" className="mr-1 inline-block size-2 motion-safe:animate-pulse rounded-full bg-current" />}
          {state[0]}
        </span>
      </h2>
      {err && <p className="error">Lost connection, retrying… ({err})</p>}
      <p>
        Chrome extension:{' '}
        {extOk ? <span className="badge ok">connected · checked {ago(a.extensionSeenAt!, now)}</span> : <span className="badge warn">{a.extensionSeenAt ? `last seen ${ago(a.extensionSeenAt, now)}` : 'not seen yet'}: keep Chrome open with the extension on</span>}
      </p>

      <div aria-live="polite">
        <h3>Now</h3>
        {a.now.length ? (
          <ul>
            {a.now.map((n, i) => (
              <li key={i}>
                <span aria-hidden="true" className="mr-2 inline-block motion-safe:animate-spin">⟳</span>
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
      <p>
        Waiting: <b>{a.waiting.ready}</b> ready to submit · <Link href="/review"><b>{a.waiting.review}</b> need your answers</Link>
        {a.waiting.needsYou > 0 && <> · <Link href="/applications"><b>{a.waiting.needsYou}</b> stopped, need you</Link></>}
      </p>

      <h3>Recent</h3>
      {a.recent.length ? (
        <ul>
          {a.recent.map((r, i) => (
            <li key={i}>
              <span className="muted">{ago(r.at, now)}</span> · <Link href={`/jobs/${r.jobId}/form`}>{r.text}</Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Nothing yet.</p>
      )}
    </section>
  );
}
