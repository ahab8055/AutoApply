'use client';

import type { ApplicationStatus } from '@autoapply/shared';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { Nav } from '../nav';
import { statusLabel, statusTone } from '../status';

type Row = { id: string; jobId: string; status: ApplicationStatus; createdAt: string; updatedAt: string; title: string; company: string; url: string; openItems: number };
const STATUSES: ApplicationStatus[] = ['needs_review', 'ready', 'submitting', 'submitted', 'uncertain', 'needs_user', 'interview', 'rejected', 'withdrawn'];

/** Application history (PRD §5.12): filter by company, status, date. */
export default function ApplicationsPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState('');
  const [company, setCompany] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  useEffect(() => void api<Row[]>('/applications').then(setRows, (e: Error) => setErr(e.message)), []);
  // deep link from the dashboard: /applications?status=uncertain. Read once on load (useSearchParams would need a Suspense boundary)
  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get('status') as ApplicationStatus | null;
    if (s && STATUSES.includes(s)) setStatus(s);
  }, []);

  const shown = useMemo(() => {
    const c = company.trim().toLowerCase();
    return (rows ?? []).filter((r) => {
      const day = r.updatedAt.slice(0, 10);
      return (!c || r.company.toLowerCase().includes(c)) && (!status || r.status === status) && (!from || day >= from) && (!to || day <= to);
    });
  }, [rows, company, status, from, to]);

  return (
    <main className="wide">
      <Nav />
      <h1>Applications</h1>
      {err && <p className="error">{err}</p>}
      <section className="card" aria-label="Application history">
      <div className="grid">
        <div><label htmlFor="f-c">Company</label><input id="f-c" value={company} onChange={(e) => setCompany(e.target.value)} /></div>
        <div>
          <label htmlFor="f-s">Status</label>
          <select id="f-s" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Any</option>
            {STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
          </select>
        </div>
        <div><label htmlFor="f-from">Updated from</label><input id="f-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div><label htmlFor="f-to">Updated to</label><input id="f-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
      </div>
      {!rows && !err && <><p role="status" className="sr-only">Loading…</p><div className="skeleton mt-4 h-64" /></>}
      {rows && (
        <>
          <p className="muted text-[13px]">{shown.length} of {rows.length}</p>
          {shown.length === 0 ? <p className="empty">No applications match these filters.</p> : (
          <div className="table-wrap">
          <table>
            <thead><tr><th scope="col">Job</th><th scope="col">Status</th><th scope="col">Updated</th><th scope="col">Posting</th></tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id}>
                  <td><Link href={`/jobs/${r.jobId}/form`}>{r.title}</Link><br /><span className="muted">{r.company}</span></td>
                  <td><span className={`badge ${statusTone(r.status)}`}>{statusLabel(r.status)}</span>{r.openItems > 0 && <span className="muted"> · {r.openItems} in review</span>}</td>
                  <td>{new Date(r.updatedAt).toLocaleString()}</td>
                  <td><a href={r.url} target="_blank" rel="noreferrer">Original ↗</a></td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          )}
        </>
      )}
      </section>
    </main>
  );
}
