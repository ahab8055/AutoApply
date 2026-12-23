'use client';

import type { AppEvent, Application, ApplicationStatus, FieldState, FormDetection, ReviewItem, SubmissionsToday } from '@autoapply/shared';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../../api';
import { Nav } from '../../../nav';
import { statusLabel, statusTone, timelineText } from '../../../status';

type Prepared = { application: Application; items: ReviewItem[] };
type Attempt = { id: string; status: string; detail: string | null; confirmation: string | null; createdAt: string };

const AFTER_SUBMIT: ApplicationStatus[] = ['submitted', 'interview', 'rejected', 'withdrawn'];

const BADGE: Record<FieldState, string> = { fillable: 'ok', completed: 'ok', review: 'warn', missing: 'warn', unsupported: '' };

export default function FormPage() {
  const { id } = useParams<{ id: string }>();
  const [d, setD] = useState<FormDetection | null>(null);
  const [err, setErr] = useState('');
  const [app, setApp] = useState<Prepared | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    api<FormDetection>(`/jobs/${id}/form`).then(setD, (e: Error) => setErr(e.message));
    api<Prepared | null>(`/jobs/${id}/application`).then(setApp, (e: Error) => setErr(e.message));
  }, [id]);
  useEffect(load, [load]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [today, setToday] = useState<SubmissionsToday | null>(null);
  const [events, setEvents] = useState<AppEvent[]>([]);
  const [notes, setNotes] = useState('');
  const appId = app?.application.id;
  const status = app?.application.status;
  useEffect(() => {
    if (!appId) return;
    api<Attempt[]>(`/applications/${appId}/attempts`).then(setAttempts, () => {});
    api<SubmissionsToday>('/submissions/today').then(setToday, () => {});
    api<AppEvent[]>(`/applications/${appId}/events`).then(setEvents, () => {});
    // the worker reports asynchronously: poll while it runs
    if (status !== 'submitting') return;
    const t = setTimeout(() => api<Prepared>(`/applications/${appId}`).then(setApp, () => {}), 3000);
    return () => clearTimeout(t);
  }, [appId, status, app]);
  const act = (path: string, body?: unknown) => {
    setBusy(true);
    setErr('');
    api(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined })
      .then(() => api<Prepared | null>(`/jobs/${id}/application`).then(setApp))
      .catch((e: Error) => setErr(e.message))
      .finally(() => setBusy(false));
  };
  useEffect(() => setNotes(app?.application.notes ?? ''), [app?.application.notes]);
  const patch = (body: { status?: string; notes?: string }) => {
    setBusy(true);
    setErr('');
    api<Prepared>(`/applications/${appId}`, { method: 'PATCH', body: JSON.stringify(body) }).then(setApp, (e: Error) => setErr(e.message)).finally(() => setBusy(false));
  };
  const prepare = () => {
    setBusy(true);
    setErr('');
    api<Prepared>(`/jobs/${id}/apply`, { method: 'POST' }).then(setApp, (e: Error) => setErr(e.message)).finally(() => setBusy(false));
  };
  const open = app?.items.filter((i) => i.status === 'pending' || i.status === 'in_progress').length ?? 0;

  return (
    <main className="wide">
      <Nav />
      <p className="mt-6 mb-0 text-[13px]"><a href="/jobs">← Jobs</a> · <a href="/answers">Saved answers</a> · <a href="/profile">Profile</a></p>
      <h1 className="mt-2">Application form</h1>
      <p className="lead">Fields read from the job's application form (Greenhouse or Ashby) and matched to your profile and saved answers. Nothing is submitted until you click Submit (max 15 per day). Review PDF opens the exact resume that will be uploaded. Sensitive questions need your confirmation once; differently worded questions reuse an answer only when they mean the same.</p>
      <section className="card" aria-label="Actions">
      <div className="row">
        <button type="button" onClick={prepare} disabled={busy || (!!status && ['submitting', 'uncertain', ...AFTER_SUBMIT].includes(status))}>{app ? 'Refresh application' : 'Prepare application'}</button>
        {app && <span className={`badge ${statusTone(app.application.status)}`}>{statusLabel(app.application.status)}</span>}
        {(status === 'ready' || status === 'needs_user') && (
          <>
            <button type="button" onClick={() => act(`/applications/${appId}/submit`)} disabled={busy}>Submit application</button>
            <button type="button" className="secondary" onClick={() => window.open(`/api/jobs/${id}/submit-resume`, '_blank', 'noopener')}>Review PDF</button>
          </>
        )}
        {(!status || status === 'needs_review' || status === 'ready' || status === 'needs_user') && (
          <button type="button" className="secondary" disabled={busy} onClick={() => window.confirm('Mark this job as already submitted? AutoApply will never apply to it.') && act(`/jobs/${id}/mark-submitted`)}>
            Already submitted
          </button>
        )}
        {today && <span className="muted">Today: {today.submitted}/{today.limit} submitted{today.inFlight + today.uncertain > 0 && `, ${today.inFlight + today.uncertain} unconfirmed`}</span>}
        {open > 0 && <a href="/review">{open} item{open > 1 && 's'} in review →</a>}
      </div>
      {attempts[0] && (
        <p className="muted mb-0 text-[13px]">Last attempt {new Date(attempts[0].createdAt).toLocaleString()}: <b>{attempts[0].status}</b>{attempts[0].detail && ` — ${attempts[0].detail}`}{attempts[0].confirmation && <><br />Confirmation: {attempts[0].confirmation}</>}</p>
      )}
      </section>
      {status === 'submitting' && <p role="status" className="callout py-3">The AutoApply Chrome extension is filling the form in a tab of your Chrome. If a CAPTCHA or missing field appears, finish it there and click Submit yourself (10 min).</p>}
      {status === 'uncertain' && (
        <div className="callout pb-4">
          <p><b>Submit was clicked but no confirmation was seen.</b> It may have gone through. AutoApply never retries this on its own. Check your email or the company site, then tell us:</p>
          <div className="row">
            <button type="button" onClick={() => act(`/applications/${appId}/resolve`, { submitted: true })} disabled={busy}>It was submitted</button>
            <button type="button" onClick={() => act(`/applications/${appId}/resolve`, { submitted: false })} disabled={busy}>It was not submitted</button>
          </div>
        </div>
      )}
      {app && (
        <section className="card" aria-labelledby="h-track">
          <h2 id="h-track">Tracking</h2>
          <div className="row">
            {status && AFTER_SUBMIT.includes(status) && (['interview', 'rejected'] as const).map((s) => (
              <button key={s} type="button" className="secondary" disabled={busy || status === s} onClick={() => patch({ status: s })}>Mark {s}</button>
            ))}
            {status && !['submitting', 'uncertain', 'withdrawn'].includes(status) && (
              <button type="button" className="secondary" disabled={busy} onClick={() => patch({ status: 'withdrawn' })}>Mark withdrawn</button>
            )}
          </div>
          <label htmlFor="notes">Notes</label>
          <textarea id="notes" value={notes} maxLength={5000} onChange={(e) => setNotes(e.target.value)} />
          <button type="button" className="secondary" disabled={busy || notes === app.application.notes} onClick={() => patch({ notes })}>Save notes</button>
          {events.length > 0 && (
            <>
              <h3>Timeline</h3>
              <ul className="timeline">{events.map((e) => <li key={e.id}>{timelineText(e)}<span className="stamp">{new Date(e.at).toLocaleString()}</span></li>)}</ul>
            </>
          )}
        </section>
      )}
      {err && <p className="error" role="alert">{err}</p>}
      <section className="card" aria-labelledby="h-fields">
      <h2 id="h-fields">Form fields</h2>
      <p className="muted mt-0 text-[13px]">Preparing saves this form and sends every uncertain field to the review queue. Your answers there override the mapping below. Changes are locked once submitting starts.</p>
      {!d && !err && <><p role="status" className="sr-only">Reading form…</p><div className="skeleton h-48" /></>}
      {d && (
        <>
          <p className="row">
            {(Object.entries(d.counts) as [FieldState, number][]).filter(([, n]) => n).map(([s, n]) => <span key={s} className={`badge ${BADGE[s]}`}>{n} {s}</span>)}{' '}
            {d.blocking ? <b>{d.blocking} required field{d.blocking > 1 && 's'} need you before applying</b> : <b>Ready: every required field is fillable</b>}
          </p>
          <div className="table-wrap">
          <table>
            <thead><tr><th scope="col">Field</th><th scope="col">Type</th><th scope="col">State</th><th scope="col">Value</th><th scope="col">Why</th></tr></thead>
            <tbody>
              {d.fields.map((f) => (
                <tr key={f.name}>
                  <td>{f.label}{f.required && <span aria-label="required"> *</span>}<br /><span className="muted">{f.group}</span></td>
                  <td>{f.type}</td>
                  <td><span className={`badge ${BADGE[f.state]}`}>{f.state}</span>{f.confidence > 0 && <span className="muted"> {Math.round(f.confidence * 100)}%</span>}</td>
                  <td>{Array.isArray(f.value) ? f.value.map((v) => f.options.find((o) => o.value === v)?.label ?? v).join(', ') : (f.options.find((o) => o.value === f.value)?.label ?? f.value ?? '—')}</td>
                  <td className="muted">{f.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </>
      )}
      </section>
    </main>
  );
}
