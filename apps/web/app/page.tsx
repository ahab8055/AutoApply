'use client';

import { MATCH_CLASS_LABELS, type AppNotification, type AutomationState, type JobRecord, type SubmissionsToday } from '@autoapply/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from './api';
import { Nav } from './nav';
import { NotificationList } from './notification-list';
import { ActivityPanel } from './activity-panel';

export default function Dashboard() {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [jobs, setJobs] = useState<Omit<JobRecord, 'description'>[] | null>(null);
  const [err, setErr] = useState('');
  const [apps, setApps] = useState<{ id: string; jobId: string; status: string; openItems: number; title: string; company: string; updatedAt: string }[] | null>(null);
  const [auto, setAuto] = useState<AutomationState | null>(null);
  const [notes, setNotes] = useState<AppNotification[]>([]);
  const [today, setToday] = useState<SubmissionsToday | null>(null);

  useEffect(() => {
    fetch('/api/auth/me').then(async (res) => {
      if (res.status === 401) return router.replace('/login');
      if (res.ok) setEmail((await res.json()).email);
    });
    // shortcut: stats computed client-side from GET /jobs (capped at 1000 rows); move to a SQL count endpoint if that cap is hit
    api<Omit<JobRecord, 'description'>[]>('/jobs').then(setJobs, (e: Error) => setErr(e.message));
    api<NonNullable<typeof apps>>('/applications').then(setApps, (e: Error) => setErr(e.message));
    api<AutomationState>('/automation').then(setAuto, () => {});
    api<AppNotification[]>('/notifications').then((l) => setNotes(l.slice(0, 5)), () => {});
    api<SubmissionsToday>('/submissions/today').then(setToday, (e: Error) => setErr(e.message));
  }, [router]);

  if (!email) return <main><p className="muted">Loading…</p></main>;

  return (
    <main>
      <Nav />
      <h1>AutoApply</h1>
      <p className="muted">Signed in as {email}</p>
      <ActivityPanel />
      <section className="card" aria-labelledby="h-stats">
        <h2 id="h-stats">Jobs</h2>
        {err && <p className="error">{err}</p>}
        {jobs && apps && <JobStats jobs={jobs} applied={appliedIds(apps)} />}
        <h3>Top new matches</h3>
        {jobs && apps && <TopMatches jobs={jobs} applied={appliedIds(apps)} />}
        <p><Link href="/jobs">All jobs →</Link></p>
      </section>
      <section className="card" aria-labelledby="h-apps">
        <h2 id="h-apps">Applications</h2>
        {today && <p><b>Today: {today.submitted}/{today.limit} submitted</b>{today.inFlight + today.uncertain > 0 && <span className="muted"> · {today.inFlight} in progress, {today.uncertain} unconfirmed (count toward the limit)</span>}</p>}
        {apps && (
          <p>
            {apps.length} prepared · {apps.filter((a) => a.status === 'ready').length} ready · {apps.filter((a) => a.status === 'needs_review').length} need review ·{' '}
            <Link href="/review">{apps.reduce((n, a) => n + a.openItems, 0)} questions in review →</Link>
          </p>
        )}
        {apps && apps.length > 0 && (
          <ul>{apps.slice(0, 5).map((a) => <li key={a.id}><Link href={`/jobs/${a.jobId}/form`}>{a.title}</Link> <span className="muted">@ {a.company} · {a.status.replace('_', ' ')}</span></li>)}</ul>
        )}
        <p><Link href="/applications">All applications →</Link></p>
      </section>
      <section className="card" aria-labelledby="h-auto">
        <h2 id="h-auto">Automation</h2>
        {auto && (
          <p>
            <span className={`badge ${auto.paused ? 'warn' : 'ok'}`}>{auto.paused ? 'paused' : 'running'}</span> · auto-submit {auto.autoSubmit ? 'on' : 'off'} · <Link href="/automation">Control &amp; logs →</Link>
          </p>
        )}
        <h3>Recent notifications</h3>
        {notes.length ? <NotificationList items={notes} /> : <p className="muted">None yet.</p>}
        <p><Link href="/notifications">All notifications →</Link></p>
      </section>
    </main>
  );
}

type Row = Omit<JobRecord, 'description'>;

// submitted, or later marked interview/rejected/withdrawn by the user: the job was applied to
const APPLIED = new Set(['submitted', 'interview', 'rejected', 'withdrawn']);
const appliedIds = (apps: { jobId: string; status: string }[]) => new Set(apps.filter((a) => APPLIED.has(a.status)).map((a) => a.jobId));

function JobStats({ jobs, applied }: { jobs: Row[]; applied: Set<string> }) {
  // match counts show only jobs still open to apply to
  const n = (f: (j: Row) => boolean) => jobs.filter((j) => !applied.has(j.id) && f(j)).length;
  const tiles: [string, number][] = [
    ['Discovered', jobs.length],
    ['Applied', applied.size],
    [MATCH_CLASS_LABELS.strong, n((j) => j.matchClass === 'strong')],
    [MATCH_CLASS_LABELS.good, n((j) => j.matchClass === 'good')],
    [MATCH_CLASS_LABELS.low, n((j) => j.matchClass === 'low')],
    ['Scoring', n((j) => !j.matchClass && j.matchStatus !== 'failed')],
    ['Score failed', n((j) => j.matchStatus === 'failed')],
    ['Saved', n((j) => j.triage === 'saved')],
    ['Ignored', n((j) => j.triage === 'ignored')],
  ];
  return (
    <div className="tiles">
      {tiles.map(([label, v]) => <div key={label} className="tile"><b>{v}</b><span className="muted">{label}</span></div>)}
    </div>
  );
}

function TopMatches({ jobs, applied }: { jobs: Row[]; applied: Set<string> }) {
  const top = jobs
    .filter((j) => !applied.has(j.id) && j.triage === 'new' && j.matchScore !== null && j.matchClass !== 'low')
    .sort((a, b) => b.matchScore! - a.matchScore!)
    .slice(0, 5);
  if (!top.length) return <p className="muted">No untriaged strong or good matches.</p>;
  return (
    <ul>
      {top.map((j) => (
        <li key={j.id}>
          <a href={j.url} target="_blank" rel="noopener noreferrer">{j.title}</a> <span className="muted">at {j.company}</span> <span className={`badge ${j.matchClass === 'strong' ? 'ok' : ''}`}>{j.matchScore}</span>
        </li>
      ))}
    </ul>
  );
}
