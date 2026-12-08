'use client';

import type { Application, FieldValue, ReviewItem } from '@autoapply/shared';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { Nav } from '../nav';

type QueueRow = { item: ReviewItem; jobId: string; title: string; company: string };
type Result = { application: Application; items: ReviewItem[]; saved?: boolean };

export default function ReviewPage() {
  const [rows, setRows] = useState<QueueRow[] | null>(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const load = useCallback(() => api<QueueRow[]>('/review-items').then(setRows, (e: Error) => setErr(e.message)), []);
  useEffect(() => void load(), [load]);

  const done = (r: QueueRow, res: Result) => {
    setErr('');
    setMsg(res.application.status === 'ready' ? `${r.title} at ${r.company}: application ready, nothing left to review.` : res.saved ? 'Answered and saved for reuse.' : 'Answered.');
    load();
  };

  const groups = new Map<string, QueueRow[]>();
  for (const r of rows ?? []) groups.set(r.jobId, [...(groups.get(r.jobId) ?? []), r]);

  return (
    <main className="wide">
      <Nav />
      <h1>Review queue</h1>
      <p className="lead">Questions an application can&rsquo;t answer safely on its own: missing, unverified, reworded or sensitive. Answers saved for reuse fill the same question next time, and questions worded differently that mean the same. Sensitive ones need your confirmation once.</p>
      {err && <p className="error" role="alert">{err}</p>}
      {msg && <p role="status">{msg}</p>}
      {!rows && !err && <div className="skeleton mt-4 h-64" />}
      {rows?.length === 0 && <p className="empty">Nothing to review. Prepare an application from a job&rsquo;s Form page.</p>}
      {[...groups.entries()].map(([jobId, items]) => (
        <section key={jobId} className="card" aria-label={`${items[0].title} at ${items[0].company}`}>
          <header>
            <h2>{items[0].title} <span className="muted font-normal">— {items[0].company}</span></h2>
            <span className="row"><span className="badge warn">{items.length} open</span><a href={`/jobs/${jobId}/form`}>Form →</a></span>
          </header>
          {items.map((r) => <Item key={r.item.id} row={r} onDone={(res) => done(r, res)} onError={setErr} />)}
        </section>
      ))}
    </main>
  );
}

function Item({ row, onDone, onError }: { row: QueueRow; onDone: (r: Result) => void; onError: (m: string) => void }) {
  const { item } = row;
  const f = item.field;
  const [value, setValue] = useState<FieldValue>(item.suggested ?? (f.type === 'multiselect' ? [] : ''));
  const [save, setSave] = useState(f.type !== 'multiselect');
  const [started, setStarted] = useState(item.status !== 'pending');
  const id = `ri-${item.id}`;
  const start = () => {
    if (started) return;
    setStarted(true);
    void api(`/review-items/${item.id}/start`, { method: 'POST' }).catch(() => {});
  };
  const post = (path: string, body?: unknown) =>
    api<Result>(`/review-items/${item.id}/${path}`, { method: 'POST', body: body ? JSON.stringify(body) : undefined }).then(onDone, (e: Error) => onError(e.message));
  const label = (v: string) => f.options.find((o) => o.value === v)?.label ?? v;
  const suggested = item.suggested === null ? null : Array.isArray(item.suggested) ? item.suggested.map(label).join(', ') : label(item.suggested);

  return (
    <form className="review-item" onFocus={start} onSubmit={(e) => { e.preventDefault(); post('answer', { value, save }); }}>
      <label htmlFor={id}>{f.label}{f.required && <span aria-label="required"> *</span>}</label>
      <p className="muted mt-1 text-[13px]">{item.reason}{suggested && <> · Suggested: <b>{suggested}</b></>}</p>
      {f.type === 'select' ? (
        <select id={id} value={value as string} onChange={(e) => setValue(e.target.value)} required>
          <option value="">Choose…</option>
          {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ) : f.type === 'multiselect' ? (
        <fieldset id={id}>
          {f.options.map((o) => (
            <label key={o.value} className="check">
              <input type="checkbox" checked={(value as string[]).includes(o.value)} onChange={(e) => setValue(e.target.checked ? [...(value as string[]), o.value] : (value as string[]).filter((v) => v !== o.value))} /> {o.label}
            </label>
          ))}
        </fieldset>
      ) : f.type === 'text' || f.type === 'textarea' ? (
        <textarea id={id} value={value as string} onChange={(e) => setValue(e.target.value)} required rows={f.type === 'text' ? 1 : 4} />
      ) : (
        <p className="error">This {f.type} field can&rsquo;t be answered here. {f.type === 'file' && 'Upload a resume, then prepare the application again.'}</p>
      )}
      {f.type !== 'multiselect' && f.type !== 'file' && f.type !== 'unknown' && (
        <label className="check"><input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} /> Save for reuse (exact wording only)</label>
      )}
      <div className="row">
        {['text', 'textarea', 'select', 'multiselect'].includes(f.type) && <button type="submit">Answer</button>}
        {!f.required && <button type="button" className="secondary" onClick={() => post('dismiss')}>Leave blank</button>}
      </div>
    </form>
  );
}
