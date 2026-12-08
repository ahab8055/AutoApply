'use client';

import type { TailoredRecord, TailoredResume } from '@autoapply/shared';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../../api';
import { Nav } from '../../../nav';

const dates = (a: string, b: string) => [a, b].filter(Boolean).join(' – ');

export default function TailoredResumePage() {
  const { id } = useParams<{ id: string }>();
  const [t, setT] = useState<TailoredRecord | null>(null);
  const [err, setErr] = useState('');

  const load = useCallback(() => api<TailoredRecord>(`/jobs/${id}/tailored`).then(setT, (e: Error) => setErr(e.message)), [id]);
  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (t?.status !== 'pending') return;
    const h = setInterval(load, 3000);
    return () => clearInterval(h);
  }, [t?.status, load]);

  const regenerate = () => {
    setErr('');
    api(`/jobs/${id}/tailor`, { method: 'POST' }).then(load, (e: Error) => setErr(e.message));
  };

  return (
    <main className="wide">
      <div className="no-print">
        <Nav />
        <p className="mt-6 mb-0 text-[13px]"><a href="/jobs">← Jobs</a></p>
        <h1 className="mt-2">Tailored resume</h1>
        <p className="lead">Built only from your profile: employers, titles, dates and education are copied as-is; the AI only picks and rephrases. Every version passes a fabrication check before it is saved.</p>
        {err && <p className="error">{err}</p>}
        {t?.status === 'pending' && <p role="status" className="callout py-3">Generating… (one LLM call, usually under a minute)</p>}
        {t?.status === 'failed' && (
          <div role="alert">
            <p className="error">{t.error}</p>
            {t.violations && <ul>{t.violations.map((v) => <li key={v}>{v}</li>)}</ul>}
            {t.content && <p className="muted">Showing the last version that passed.</p>}
          </div>
        )}
        <div className="row">
          {t?.content && <button type="button" onClick={() => window.print()}>Print / Save as PDF</button>}
          {t?.content && <a className="btn secondary" href={`/api/jobs/${id}/tailored.docx`}>Download DOCX</a>}
          <button type="button" className="secondary" disabled={t?.status === 'pending'} onClick={regenerate}>Regenerate</button>
        </div>
      </div>
      {t?.content && <Resume r={t.content} />}
    </main>
  );
}

function Resume({ r }: { r: TailoredResume }) {
  return (
    <article className="card resume">
      <h1>{r.name}</h1>
      <p><b>{r.title}</b></p>
      <p className="muted">{r.contact.join(' · ')}</p>
      {r.summary && <><h2>Summary</h2><p>{r.summary}</p></>}
      {r.skills.length > 0 && <><h2>Skills</h2><p>{r.skills.join(', ')}</p></>}
      {r.experience.length > 0 && <h2>Experience</h2>}
      {r.experience.map((e, i) => (
        <section key={i}>
          <p><b>{e.title} — {e.company}</b> <span className="muted">{[e.location, dates(e.startDate, e.endDate)].filter(Boolean).join(' · ')}</span></p>
          <ul>{e.highlights.map((h, j) => <li key={j}>{h}</li>)}</ul>
        </section>
      ))}
      {r.projects.length > 0 && <><h2>Projects</h2>{r.projects.map((p, i) => <p key={i}><b>{p.name}</b>{p.description && ` — ${p.description}`}</p>)}</>}
      {r.education.length > 0 && <><h2>Education</h2>{r.education.map((e, i) => <p key={i}><b>{[e.degree, e.field].filter(Boolean).join(', ') || e.institution}</b> <span className="muted">{e.degree || e.field ? `${e.institution} · ` : ''}{dates(e.startDate, e.endDate)}</span></p>)}</>}
      {r.certifications.length > 0 && <><h2>Certifications</h2>{r.certifications.map((c, i) => <p key={i}><b>{c.name}</b> <span className="muted">{[c.issuer, c.date].filter(Boolean).join(' · ')}</span></p>)}</>}
    </article>
  );
}
