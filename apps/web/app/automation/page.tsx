'use client';

import type { AutomationRun, AutomationState } from '@autoapply/shared';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { Nav } from '../nav';
import { ActivityPanel, useActivity } from '../activity-panel';

const fmt = (s: string | null) => (s ? new Date(s).toLocaleString() : '—');
const errorOf = (o: unknown) => {
  if (!o || typeof o !== 'object') return '';
  const r = o as { message?: string; error?: string; skipped?: string };
  return r.message ?? r.error ?? r.skipped ?? '';
};

/** Automation logs + global pause (PRD §5.14, ADR 0010). */
export default function AutomationPage() {
  const [st, setSt] = useState<AutomationState | null>(null);
  const [runs, setRuns] = useState<AutomationRun[] | null>(null);
  const [queue, setQueue] = useState('');
  const [state, setState] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState('');

  const load = useCallback(() => {
    api<AutomationState>('/automation').then(setSt, (e: Error) => setErr(e.message));
    const q = new URLSearchParams({ ...(queue && { queue }), ...(state && { state }) });
    api<AutomationRun[]>(`/automation/runs?${q}`).then(setRuns, (e: Error) => setErr(e.message));
  }, [queue, state]);
  useEffect(load, [load]);
  useEffect(() => {
    window.addEventListener('automation-changed', load);
    return () => window.removeEventListener('automation-changed', load);
  }, [load]);
  const live = useActivity();

  const patch = (body: Partial<AutomationState>) => {
    setBusy(true);
    setErr('');
    api<AutomationState>('/automation', { method: 'PATCH', body: JSON.stringify(body) }).then(() => window.dispatchEvent(new Event('automation-changed')), (e: Error) => setErr(e.message)).finally(() => setBusy(false));
  };
  const retry = (r: AutomationRun) => api(`/automation/runs/${r.queue}/${r.id}/retry`, { method: 'POST' }).then(load, (e: Error) => setErr(e.message));
  const connect = () => api<{ token: string }>('/auth/extension-token', { method: 'POST' }).then((r) => setToken(r.token), (e: Error) => setErr(e.message));
  const queues = [...new Set((runs ?? []).map((r) => r.queue))].sort();

  return (
    <main className="wide">
      <Nav />
      <h1>Automation</h1>
      {err && <p className="error">{err}</p>}
      <ActivityPanel live={live} />
      {st && (
        <section className="card" aria-labelledby="h-ctl">
          <header>
            <h2 id="h-ctl">Control</h2>
            <span><span className={`badge ${st.paused ? 'warn' : 'ok'}`}>{st.paused ? 'paused' : 'running'}</span> <span className="muted text-[13px]">since {fmt(st.updatedAt)}</span></span>
          </header>
          <div className="row">
            <button type="button" className={st.paused ? undefined : 'secondary'} onClick={() => patch({ paused: !st.paused })} disabled={busy}>{st.paused ? 'Resume automation' : 'Pause all automation'}</button>
          </div>
          <p className="muted text-[13px]">Pause stops discovery, matching, tailoring and submitting. Jobs already running finish; queued ones wait until you resume. Worker results and the daily-limit bookkeeping keep running.</p>
          <label className="check items-start">
            <input type="checkbox" className="mt-1 shrink-0" checked={st.autoSubmit} disabled={busy} onChange={(e) => patch({ autoSubmit: e.target.checked })} />
            Full automation: Good/Strong matches are tailored and prepared on their own (best first, up to 8 prepared at a time), checked every 5 min; ready ones are submitted one every 10 min, max 15/day. Needs the Chrome extension running; questions it can&rsquo;t answer go to Review once.
          </label>
        </section>
      )}
      <section className="card" aria-labelledby="h-ext">
        <h2 id="h-ext">Chrome extension</h2>
        <p className="lead">
          Submissions run in your own Chrome through the AutoApply extension (load <code>apps/extension</code> unpacked at chrome://extensions). It fills at a human pace and hands any CAPTCHA to you. Paste this token into the extension&rsquo;s settings. It expires after 90 days; treat it like a password.
        </p>
        {token ? (
          <p>
            <label htmlFor="ext-token">Token (shown once)</label>
            <input id="ext-token" readOnly value={token} onFocus={(e) => e.target.select()} className="font-mono" />
          </p>
        ) : (
          <button type="button" onClick={connect}>Connect extension</button>
        )}
      </section>
      <section className="card" aria-labelledby="h-runs">
        <header>
          <h2 id="h-runs">Run history</h2>
          <button type="button" className="secondary" onClick={load}>Refresh</button>
        </header>
        <div className="grid">
          <div>
            <label htmlFor="f-q">Queue</label>
            <select id="f-q" value={queue} onChange={(e) => setQueue(e.target.value)}>
              <option value="">All</option>
              {queues.map((q) => <option key={q}>{q}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="f-st">State</label>
            <select id="f-st" value={state} onChange={(e) => setState(e.target.value)}>
              <option value="">Any</option>
              {['created', 'retry', 'active', 'completed', 'failed', 'cancelled'].map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
        </div>
        {!runs && !err && <div className="skeleton mt-4 h-40" />}
        {runs && (runs.length === 0 ? <p className="empty">No runs match.</p> :
          <div className="table-wrap">
          <table>
            <thead><tr><th scope="col">Queue</th><th scope="col">State</th><th scope="col">Created</th><th scope="col">Started</th><th scope="col">Finished</th><th scope="col">Result</th></tr></thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id}>
                  <td className="font-mono text-[13px]">{r.queue}</td>
                  <td><span className={`badge ${r.state === 'failed' ? 'warn' : r.state === 'completed' ? 'ok' : ''}`}>{r.state}</span>{r.retryCount > 0 && <span className="muted"> ×{r.retryCount + 1}</span>}</td>
                  <td>{fmt(r.createdOn)}</td>
                  <td>{fmt(r.startedOn)}</td>
                  <td>{fmt(r.completedOn)}</td>
                  <td className="muted">
                    {errorOf(r.output)}
                    {r.state === 'failed' && r.queue !== 'application.submit' && <button type="button" className="secondary" onClick={() => retry(r)}>Retry</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </section>
    </main>
  );
}
