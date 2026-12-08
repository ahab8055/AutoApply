'use client';

import type { ResumeExtraction, ResumeVersion } from '@autoapply/shared';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { Nav } from '../nav';

type Detail = ResumeVersion & { extracted: ResumeExtraction | null };

export default function ResumePage() {
  const [versions, setVersions] = useState<ResumeVersion[]>([]);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api<ResumeVersion[]>('/resumes').then(setVersions, (e: Error) => setMsg({ ok: false, text: e.message })), []);
  useEffect(() => void load(), [load]);

  const master = versions[0];
  // poll while the master's extraction is running
  useEffect(() => {
    if (master?.status !== 'pending') return;
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [master?.status, load]);
  useEffect(() => {
    if (master?.status === 'done') api<Detail>(`/resumes/${master.id}`).then(setDetail);
    else setDetail(null);
  }, [master?.id, master?.status]);

  const run = (fn: () => Promise<unknown>, ok: string) => async () => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: ok });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
    setBusy(false);
  };

  async function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    await run(() => api('/resumes', { method: 'POST', body: new FormData(form) }), 'Uploaded. Extracting…')();
    form.reset();
  }

  const applyToProfile = run(async () => {
    const r = await api<{ applied: string[] }>(`/resumes/${master!.id}/apply`, { method: 'POST' });
    if (!r.applied.length) throw new Error('All sections are already verified; nothing was changed.');
  }, 'Copied to profile as unverified. Review and verify each section on the Profile page.');

  const x = detail?.extracted;

  return (
    <main className="wide">
      <Nav />
      <h1>Master resume</h1>
      <p className="lead">Each upload becomes a new version. Originals are never modified. The newest version is your master resume.</p>

      <form className="card" onSubmit={upload}>
        <label htmlFor="file">Upload PDF or DOCX (max 5 MB)</label>
        <input id="file" name="file" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required />
        <button type="submit" disabled={busy}>{master ? 'Upload new version' : 'Upload'}</button>
      </form>
      <p role="status" className={msg?.ok ? 'muted' : 'error'}>{msg?.text}</p>

      {master && (
        <section className="card" aria-labelledby="h-master">
          <header>
            <h2 id="h-master">Version {master.version}: {master.filename}</h2>
            <span className={`badge ${master.status === 'done' ? 'ok' : 'warn'}`}>{master.status === 'done' ? 'extracted' : master.status}</span>
          </header>
          {master.status === 'pending' && <p className="muted" role="status">Extracting information…</p>}
          {master.status === 'failed' && (
            <>
              <p className="error">Extraction failed: {master.error}</p>
              <button type="button" onClick={run(() => api(`/resumes/${master.id}/extract`, { method: 'POST' }), 'Retrying…')} disabled={busy}>Retry extraction</button>
            </>
          )}
          {x && (
            <>
              <p><strong>{x.personal.fullName || 'Name not found'}</strong> · {x.summary.title || 'No title'} · {x.summary.yearsExperience ?? '?'} yrs</p>
              <p className="muted text-[13px]">
                {x.experience.items.length} positions · {x.education.items.length} education · {x.skills.technical.length} technical skills ·{' '}
                {x.certifications.items.length} certifications · {x.projects.items.length} projects
              </p>
              <details>
                <summary>Employment history</summary>
                <ul>
                  {x.experience.items.map((e, i) => (
                    <li key={i}>{e.title} at {e.company} ({e.startDate} – {e.current ? 'present' : e.endDate})</li>
                  ))}
                </ul>
              </details>
              <button type="button" onClick={applyToProfile} disabled={busy}>Use in profile</button>
              <p className="muted text-[13px]">Fills only sections you have not verified. Verified sections are never overwritten.</p>
            </>
          )}
        </section>
      )}

      {versions.length > 0 && (
        <section className="card">
          <h2>All versions</h2>
          <div className="table-wrap">
          <table>
            <thead><tr><th>Version</th><th>File</th><th>Uploaded</th><th>Extraction</th><th></th></tr></thead>
            <tbody>
              {versions.map((v) => (
                <tr key={v.id}>
                  <td>{v.version}</td>
                  <td>{v.filename}</td>
                  <td>{new Date(v.createdAt).toLocaleString()}</td>
                  <td><span className={`badge ${v.status === 'done' ? 'ok' : v.status === 'failed' ? 'warn' : ''}`}>{v.status}</span></td>
                  <td><a href={`/api/resumes/${v.id}/file`}>Download</a></td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </section>
      )}
    </main>
  );
}
