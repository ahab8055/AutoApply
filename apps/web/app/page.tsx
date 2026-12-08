'use client';

import { MATCH_CLASS_LABELS, type JobRecord, type SubmissionsToday } from '@autoapply/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from './api';
import { Nav } from './nav';
import { ActivityPanel, until, useActivity } from './activity-panel';
import { Icon } from './icons';
import { statusLabel, statusTone } from './status';

type Row = Omit<JobRecord, 'description'>;
type App = { id: string; jobId: string; status: string; openItems: number; title: string; company: string; updatedAt: string };

export default function Dashboard() {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [jobs, setJobs] = useState<Row[] | null>(null);
  const [err, setErr] = useState('');
  const [apps, setApps] = useState<App[] | null>(null);
  const [today, setToday] = useState<SubmissionsToday | null>(null);
  const live = useActivity();

  useEffect(() => {
    fetch('/api/auth/me').then(async (res) => {
      if (res.status === 401) return router.replace('/login');
      if (res.ok) setEmail((await res.json()).email);
    });
    // shortcut: stats computed client-side from GET /jobs (capped at 1000 rows); move to a SQL count endpoint if that cap is hit
    api<Row[]>('/jobs').then(setJobs, (e: Error) => setErr(e.message));
    api<App[]>('/applications').then(setApps, (e: Error) => setErr(e.message));
    api<SubmissionsToday>('/submissions/today').then(setToday, (e: Error) => setErr(e.message));
  }, [router]);

  if (!email) return <main className="wide" aria-busy="true"><p className="sr-only">Loading…</p><div className="skeleton mt-6 h-24" /><div className="skeleton mt-4 h-64" /></main>;

  const applied = apps && appliedIds(apps);
  const s = jobs && applied ? jobStats(jobs, applied) : null;
  const by = (status: string) => apps?.filter((a) => a.status === status).length ?? 0;

  return (
    <main className="wide">
      <Nav />
      <h1>Dashboard</h1>
      <p className="muted mt-0">Signed in as {email}</p>
      {err && <p className="error" role="alert">{err}</p>}

      {apps && live.a ? <NeedsYou apps={apps} live={live} /> : <div className="skeleton mt-4 h-20" />}

      <section className="kpis" aria-label="Key numbers">
        <div className="kpi">
          <span>Submitted today <Icon name="applications" /></span>
          <b><Num v={today && `${today.submitted}/${today.limit}`} /></b>
          <div className="meter my-2" role="progressbar" aria-label="Daily submission limit used" aria-valuemin={0} aria-valuemax={today?.limit ?? 0} aria-valuenow={today?.submitted ?? 0}>
            <div style={{ width: `${today ? Math.min(100, (today.submitted / today.limit) * 100) : 0}%` }} />
          </div>
          {today && today.inFlight + today.uncertain > 0 ? `${today.inFlight} in progress, ${today.uncertain} unconfirmed (count toward the limit)` : 'Verified submissions only'}
        </div>
        <Link href="/applications" className="kpi ok">
          <span>Applied <Icon name="review" /></span>
          <b><Num v={s?.applied} /></b>
          {apps ? `${by('interview')} at interview stage` : ' '}
        </Link>
        <Link href="/jobs" className="kpi">
          <span>Open matches <Icon name="star" /></span>
          <b><Num v={s && s.strong + s.good} /></b>
          {s ? `${s.strong} ${MATCH_CLASS_LABELS.strong} · ${s.good} ${MATCH_CLASS_LABELS.good}` : ' '}
        </Link>
      </section>

      <div className="cols">
        <ActivityPanel live={live} recent={5} />
        <section className="card" aria-labelledby="h-top">
          <h2 id="h-top">Top new matches</h2>
          {jobs && applied ? <TopMatches jobs={jobs} applied={applied} /> : <div className="skeleton h-40" />}
          <p className="card-foot"><Link href="/jobs">All jobs →</Link></p>
        </section>
      </div>

      <div className="cols">
        <section className="card" aria-labelledby="h-stats">
          <h2 id="h-stats">Where everything stands</h2>
          {s && apps ? (
            <>
              <div className="groups">
                <Group title="Scoring" rows={[['Waiting for a score', s.scoring], ['Score failed', s.failed]]} />
                <Group title="Open matches" rows={[[MATCH_CLASS_LABELS.strong, s.strong], [MATCH_CLASS_LABELS.good, s.good], [MATCH_CLASS_LABELS.low, s.low]]} />
                <Group title="In progress" rows={(['needs_review', 'ready', 'submitting', 'needs_user', 'uncertain'] as const).map((k) => [statusLabel(k), by(k)])} />
                <Group title="Done" rows={(['submitted', 'interview', 'rejected', 'withdrawn'] as const).map((k) => [statusLabel(k), by(k)])} />
              </div>
              <p className="card-foot muted">{s.discovered} jobs discovered · {s.saved} saved · {s.ignored} ignored</p>
            </>
          ) : <div className="skeleton h-56" />}
        </section>
        <section className="card" aria-labelledby="h-apps">
          <h2 id="h-apps">Recent applications</h2>
          {apps ? apps.length > 0 ? (
            <ul className="list">
              {apps.slice(0, 6).map((a) => (
                <li key={a.id}>
                  <span className="min-w-0"><Link href={`/jobs/${a.jobId}/form`}>{a.title}</Link> <span className="muted">@ {a.company}</span></span>
                  <span className={`badge ${statusTone(a.status)}`}>{statusLabel(a.status)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="empty">Nothing prepared yet.</p> : <div className="skeleton h-40" />}
          <p className="card-foot"><Link href="/applications">All applications →</Link></p>
        </section>
      </div>
    </main>
  );
}

/** Everything that waits on the user, most blocking first; a visible all-clear when empty (ADR 0023). */
function NeedsYou({ apps, live }: { apps: App[]; live: ReturnType<typeof useActivity> }) {
  const a = live.a!;
  const n = (status: string) => apps.filter((x) => x.status === status).length;
  const questions = apps.reduce((sum, x) => sum + x.openItems, 0);
  const withQuestions = apps.filter((x) => x.openItems > 0).length;
  const rows: [count: number, text: string, href: string, action: string][] = [
    [n('uncertain'), 'submitted without a confirmation: check and tell AutoApply what happened', '/applications?status=uncertain', 'Resolve'],
    [n('needs_user'), 'stopped mid-way (CAPTCHA or changed form)', '/applications?status=needs_user', 'Open'],
    [questions, `question${questions === 1 ? '' : 's'} in ${withQuestions} application${withQuestions === 1 ? '' : 's'}`, '/review', 'Answer'],
  ];
  const open = rows.filter(([count]) => count > 0);
  const extBlocks = !live.extOk && live.busy; // offline only blocks while automation would submit

  if (!open.length && !extBlocks) {
    return (
      <p className="allclear" role="status">
        <b>Nothing needs you.</b> {live.busy ? `Next check in ${until(a.pipeline.nextRunAt, live.now)}.` : a.paused ? 'Automation is paused.' : 'Full automation is off.'}
        {!live.extOk && <span className="muted"> Chrome extension is not connected.</span>}
      </p>
    );
  }
  return (
    <section className="needs" aria-labelledby="h-needs">
      <h2 id="h-needs">Needs you</h2>
      <ul className="list">
        {extBlocks && (
          <li>
            <span><b>Chrome extension is offline.</b> Nothing can be submitted: keep Chrome open with the extension on.</span>
            <Link className="btn" href="/automation">Set up</Link>
          </li>
        )}
        {open.map(([count, text, href, action]) => (
          <li key={href}>
            <span><b>{count}</b> {text}</span>
            <Link className="btn" href={href}>{action}</Link>
          </li>
        ))}
        {!live.extOk && !extBlocks && <li className="muted">Chrome extension is not connected (not blocking while automation is {a.paused ? 'paused' : 'off'}).</li>}
      </ul>
    </section>
  );
}

function Group({ title, rows }: { title: string; rows: (readonly [string, number])[] }) {
  return (
    <div>
      <h3>{title}</h3>
      <dl className="counts">
        {rows.map(([label, v]) => <div key={label}><dt>{label}</dt><dd>{v}</dd></div>)}
      </dl>
    </div>
  );
}

// placeholder block until the number arrives, so cards do not jump
const Num = ({ v }: { v: number | string | null | undefined }) => (v == null ? <span className="skeleton inline-block h-7 w-14 align-middle" /> : <>{v}</>);

// submitted, or later marked interview/rejected/withdrawn by the user: the job was applied to
const APPLIED = new Set(['submitted', 'interview', 'rejected', 'withdrawn']);
const appliedIds = (apps: { jobId: string; status: string }[]) => new Set(apps.filter((a) => APPLIED.has(a.status)).map((a) => a.jobId));

function jobStats(jobs: Row[], applied: Set<string>) {
  // match counts show only jobs still open to apply to
  const n = (f: (j: Row) => boolean) => jobs.filter((j) => !applied.has(j.id) && f(j)).length;
  return {
    discovered: jobs.length,
    applied: applied.size,
    strong: n((j) => j.matchClass === 'strong'),
    good: n((j) => j.matchClass === 'good'),
    low: n((j) => j.matchClass === 'low'),
    scoring: n((j) => !j.matchClass && j.matchStatus !== 'failed'),
    failed: n((j) => j.matchStatus === 'failed'),
    saved: n((j) => j.triage === 'saved'),
    ignored: n((j) => j.triage === 'ignored'),
  };
}

function TopMatches({ jobs, applied }: { jobs: Row[]; applied: Set<string> }) {
  const top = jobs
    .filter((j) => !applied.has(j.id) && j.triage === 'new' && j.matchScore !== null && j.matchClass !== 'low')
    .sort((a, b) => b.matchScore! - a.matchScore!)
    .slice(0, 5);
  if (!top.length) return <p className="empty">No untriaged strong or good matches.</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th scope="col">Job</th><th scope="col">Company</th><th scope="col">Score</th></tr></thead>
        <tbody>
          {top.map((j) => (
            <tr key={j.id}>
              <td><a href={j.url} target="_blank" rel="noopener noreferrer">{j.title}</a></td>
              <td className="muted">{j.company}</td>
              <td><span className={`badge ${j.matchClass === 'strong' ? 'ok' : ''}`}>{j.matchScore}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
