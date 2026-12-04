'use client';

import { JOB_SOURCE_KINDS, MATCH_CLASS_LABELS, WORK_MODES, type JobTriage, MATCH_CRITERIA, type JobRecord, type JobSource, type JobSourceKind, type MatchAnalysis, type MatchCriterion } from '@autoapply/shared';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { Nav } from '../nav';

type Msg = { ok: boolean; text: string } | null;
type Row = Omit<JobRecord, 'description'>;
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : '—');
const salary = (j: Row) => (j.salaryMin || j.salaryMax ? `${[j.salaryMin, j.salaryMax].filter(Boolean).map((n) => n!.toLocaleString()).join('–')} ${j.currency}`.trim() : '');
const short = (xs: string[] | null) => (xs?.length ? xs.slice(0, 5).join(', ') + (xs.length > 5 ? ` +${xs.length - 5}` : '') : '—');

export default function JobsPage() {
  const [jobs, setJobs] = useState<Row[]>([]);
  const [sources, setSources] = useState<JobSource[]>([]);
  const [kind, setKind] = useState<JobSourceKind>('greenhouse');
  const [token, setToken] = useState('');
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [srcMsg, setSrcMsg] = useState<Msg>(null);
  const [impMsg, setImpMsg] = useState<Msg>(null);
  const [jobsMsg, setJobsMsg] = useState<Msg>(null);
  const [q, setQ] = useState('');
  const [cls, setCls] = useState('');
  const [tri, setTri] = useState('active');
  const [mode, setMode] = useState('');
  const [sort, setSort] = useState<'score' | 'new'>('score');

  const load = useCallback(async () => {
    const [j, s] = await Promise.all([api<typeof jobs>('/jobs'), api<JobSource[]>('/job-sources')]);
    setJobs(j);
    setSources(s);
  }, []);
  useEffect(() => void load().catch((e: Error) => setSrcMsg({ ok: false, text: e.message })), [load]);

  async function act(set: (m: Msg) => void, fn: () => Promise<string>) {
    set(null);
    setBusy(true);
    try {
      set({ ok: true, text: await fn() });
      await load();
    } catch (e) {
      set({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const addSource = () => act(setSrcMsg, async () => {
    await api('/job-sources', { method: 'POST', body: JSON.stringify({ kind, token }) });
    setToken('');
    return 'Added. First run queued — refresh in a minute.';
  });
  const discoverHn = () => act(setSrcMsg, async () => {
    await api('/job-sources/discover-hn', { method: 'POST' });
    return 'HN discovery queued. New boards appear here in a minute or two; refresh.';
  });
  const run = (id?: string) => act(setSrcMsg, async () => {
    const r = await api<{ queued: number }>(id ? `/job-sources/${id}/run` : '/job-sources/run-all', { method: 'POST' });
    return `${r.queued} run(s) queued — refresh in a minute.`;
  });
  const remove = (s: JobSource) => {
    if (!window.confirm(`Remove ${s.kind}/${s.token}? Imported jobs are kept.`)) return;
    void act(setSrcMsg, async () => (await api(`/job-sources/${s.id}`, { method: 'DELETE' }), 'Removed.'));
  };
  const importJob = () => act(setImpMsg, async () => {
    const r = await api<{ new: number; updated: number; duplicates: number; job: JobRecord }>('/jobs/import', { method: 'POST', body: JSON.stringify({ url, text }) });
    setUrl('');
    setText('');
    const what = r.new ? 'Imported' : r.duplicates ? 'Imported, but it duplicates a job you already have' : 'Already imported — refreshed';
    return `${what}: ${r.job.title} at ${r.job.company}.`;
  });

  const rescore = () => act(setJobsMsg, async () => {
    const r = await api<{ queued: number }>('/jobs/rescore', { method: 'POST' });
    return `${r.queued} job(s) queued. Unchanged jobs are skipped; the rest are scored one at a time.`;
  });

  const triage = async (j: Row, t: JobTriage) => {
    setJobsMsg(null);
    try {
      await api(`/jobs/${j.id}`, { method: 'PATCH', body: JSON.stringify({ triage: t }) });
      setJobs((all) => all.map((x) => (x.id === j.id ? { ...x, triage: t } : x)));
    } catch (e) {
      setJobsMsg({ ok: false, text: (e as Error).message });
    }
  };

  const tailor = async (j: Row) => {
    setJobsMsg(null);
    try {
      await api(`/jobs/${j.id}/tailor`, { method: 'POST' });
      setJobs((all) => all.map((x) => (x.id === j.id ? { ...x, tailorStatus: 'pending' } : x)));
    } catch (e) {
      setJobsMsg({ ok: false, text: (e as Error).message });
    }
  };

  const needle = q.trim().toLowerCase();
  const shown = jobs
    .filter((j) =>
      (!needle || `${j.title} ${j.company}`.toLowerCase().includes(needle)) &&
      (!cls || (cls === 'none' ? !j.matchClass : j.matchClass === cls)) &&
      (tri === 'all' || (tri === 'active' ? j.triage !== 'ignored' : j.triage === tri)) &&
      (!mode || j.workMode === mode))
    .sort((a, b) => (sort === 'score' ? (b.matchScore ?? -1) - (a.matchScore ?? -1) : 0) || b.discoveredAt.localeCompare(a.discoveredAt));

  const jobList = (
      <section className="card" aria-labelledby="h-jobs">
        <h2 id="h-jobs">Jobs ({shown.length} of {jobs.length})</h2>
        <p className="muted">Match scores are AI-generated recommendations, not a guarantee of hiring eligibility.</p>
        <div className="grid">
          <div>
            <label htmlFor="f-q">Search</label>
            <input id="f-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title or company" />
          </div>
          <div>
            <label htmlFor="f-cls">Match</label>
            <select id="f-cls" value={cls} onChange={(e) => setCls(e.target.value)}>
              <option value="">Any</option>
              {Object.entries(MATCH_CLASS_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              <option value="none">Not scored</option>
            </select>
          </div>
          <div>
            <label htmlFor="f-tri">Status</label>
            <select id="f-tri" value={tri} onChange={(e) => setTri(e.target.value)}>
              <option value="active">New + saved</option>
              <option value="new">New</option>
              <option value="saved">Saved</option>
              <option value="ignored">Ignored</option>
              <option value="all">All</option>
            </select>
          </div>
          <div>
            <label htmlFor="f-mode">Work mode</label>
            <select id="f-mode" value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="">Any</option>
              {WORK_MODES.map((m) => <option key={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="f-sort">Sort</label>
            <select id="f-sort" value={sort} onChange={(e) => setSort(e.target.value as 'score' | 'new')}>
              <option value="score">Best match</option>
              <option value="new">Newest</option>
            </select>
          </div>
        </div>
        <div className="row">
          <button type="button" className="secondary" disabled={busy || !jobs.length} onClick={rescore}>Rescore all</button>
          <p role="status" className={jobsMsg?.ok ? 'muted' : 'error'}>{jobsMsg?.text}</p>
        </div>
        {shown.length === 0 ? <p className="muted">None.</p> : (
          <table>
            <thead><tr><th>Job</th><th>Match</th><th>Location</th><th>Discovered</th><th></th></tr></thead>
            <tbody>
              {shown.map((j) => (
                <tr key={j.id}>
                  <td>
                    <a href={j.url} target="_blank" rel="noopener noreferrer">{j.title}</a><br />
                    <span className="muted">{j.company}{j.employmentType && ` · ${j.employmentType}`}{salary(j) && ` · ${salary(j)}`} · {j.source}</span>
                    {j.matchingSkills && <><br /><small><b>Has:</b> {short(j.matchingSkills)} · <b>Missing:</b> {short(j.missingSkills)}</small></>}
                    <MatchDetails id={j.id} />
                  </td>
                  <td><MatchBadge job={j} /></td>
                  <td>{j.location || '—'}{j.workMode !== 'unknown' && <> <span className="badge">{j.workMode}</span></>}</td>
                  <td>{when(j.discoveredAt)}</td>
                  <td>
                    {j.triage !== 'new' && <span className={`badge ${j.triage === 'saved' ? 'ok' : ''}`}>{j.triage}</span>}
                    <div className="row">
                      {j.triage !== 'saved' && <button type="button" className="secondary" onClick={() => triage(j, 'saved')}>Save</button>}
                      {j.triage !== 'ignored' && <button type="button" className="secondary" onClick={() => triage(j, 'ignored')}>Ignore</button>}
                      {j.triage !== 'new' && <button type="button" className="secondary" onClick={() => triage(j, 'new')}>Reset</button>}
                    </div>
                    <div className="row">
                      {j.tailorStatus ? <a href={`/jobs/${j.id}/resume`}>Resume{j.tailorStatus !== 'done' && ` (${j.tailorStatus})`}</a>
                        : <button type="button" className="secondary" onClick={() => tailor(j)}>Tailor resume</button>}
                      {(j.source === 'greenhouse' || j.source === 'ashby') && <a href={`/jobs/${j.id}/form`}>Form</a>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
  );

  return (
    <main className="wide">
      <Nav />
      <h1>Jobs</h1>
      {jobList}

      <section className="card" aria-labelledby="h-src">
        <h2 id="h-src">Sources</h2>
        <p className="muted">Public Greenhouse, Lever and Ashby job boards, checked every 6 hours. Token is the company slug in the board URL (e.g. boards.greenhouse.io/<b>gitlab</b>, jobs.lever.co/<b>palantir</b>, jobs.ashbyhq.com/<b>livekit</b>).</p>
        <p className="muted">Only jobs whose title contains one of your <a href="/profile">Profile → Preferences → titles</a> are imported from boards (none set = all). &ldquo;Discover from HN&rdquo; adds every board linked in the last 3 Hacker News &ldquo;Who is hiring?&rdquo; threads; it also runs on the 3rd of each month.</p>
        <div className="grid">
          <div>
            <label htmlFor="kind">Board</label>
            <select id="kind" value={kind} onChange={(e) => setKind(e.target.value as JobSourceKind)}>
              {JOB_SOURCE_KINDS.map((k) => <option key={k}>{k}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="token">Token</label>
            <input id="token" value={token} onChange={(e) => setToken(e.target.value)} />
          </div>
        </div>
        <div className="row">
          <button type="button" disabled={busy || !token.trim()} onClick={addSource}>Add source</button>
          <button type="button" className="secondary" disabled={busy || !sources.length} onClick={() => run()}>Run all now</button>
          <button type="button" className="secondary" disabled={busy} onClick={discoverHn}>Discover from HN</button>
          <button type="button" className="secondary" onClick={() => load()}>Refresh</button>
          <p role="status" className={srcMsg?.ok ? 'muted' : 'error'}>{srcMsg?.text}</p>
        </div>
        {sources.length > 0 && (
          <table>
            <thead><tr><th>Source</th><th>Last run</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {sources.map((s) => (
                <tr key={s.id}>
                  <td>{s.kind}/{s.token}{s.origin === 'hn' && <> <span className="badge">from HN</span></>}</td>
                  <td>{when(s.lastRunAt)}</td>
                  <td>
                    {s.lastStatus === 'ok' && <span className="badge ok">OK · {s.lastCount} jobs{s.lastKept !== null && ` · ${s.lastKept} match your titles`}</span>}
                    {s.lastStatus === 'failed' && <><span className="badge warn">Failed</span> <span className="error">{s.lastError}</span></>}
                    {!s.lastStatus && <span className="badge">Not run yet</span>}
                  </td>
                  <td className="row">
                    <button type="button" className="secondary" disabled={busy} onClick={() => run(s.id)}>Run</button>
                    <button type="button" className="secondary" disabled={busy} onClick={() => remove(s)}>Remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card" aria-labelledby="h-imp">
        <h2 id="h-imp">Import a job</h2>
        <p className="muted">Greenhouse/Lever links are fetched directly. For LinkedIn, Wellfound, Career Hound or any other site, paste the job description too — those sites are never fetched.</p>
        <label htmlFor="url">Job URL</label>
        <input id="url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} />
        <label htmlFor="text">Job description (pasted)</label>
        <textarea id="text" rows={8} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="row">
          <button type="button" disabled={busy || !url.trim()} onClick={importJob}>{busy ? 'Working…' : 'Import'}</button>
          <p role="status" className={impMsg?.ok ? 'muted' : 'error'}>{impMsg?.text}</p>
        </div>
      </section>

    </main>
  );
}

function MatchBadge({ job: j }: { job: Pick<JobRecord, 'matchStatus' | 'matchScore' | 'matchClass' | 'matchError'> }) {
  if (j.matchScore !== null && j.matchClass) {
    const cls = j.matchClass === 'strong' ? 'ok' : j.matchClass === 'low' ? 'warn' : '';
    return <><span className={`badge ${cls}`}>{j.matchScore} · {MATCH_CLASS_LABELS[j.matchClass]}</span>{j.matchStatus === 'pending' && <span className="muted"> rescoring…</span>}</>;
  }
  if (j.matchStatus === 'failed') return <><span className="badge warn">Failed</span> <span className="error">{j.matchError}</span></>;
  if (j.matchStatus === 'pending') return <><span className="badge">Scoring…</span>{j.matchError && <span className="muted"> {j.matchError}</span>}</>;
  return <span className="muted">—</span>;
}

/** Analysis is loaded on first open: the list endpoint omits it. */
function MatchDetails({ id }: { id: string }) {
  const [d, setD] = useState<{ matchAnalysis: MatchAnalysis | null; description: string } | null>(null);
  const [err, setErr] = useState('');
  const a = d?.matchAnalysis;
  const open = (e: React.SyntheticEvent<HTMLDetailsElement>) => {
    if (!e.currentTarget.open || d) return;
    api<{ matchAnalysis: MatchAnalysis | null; description: string }>(`/jobs/${id}`).then(setD, (x: Error) => setErr(x.message));
  };
  return (
    <details onToggle={open}>
      <summary>Details</summary>
      {err && <p className="error">{err}</p>}
      {!d && !err && <p className="muted">Loading…</p>}
      {a && (
        <>
          <p>{a.summary}</p>
          <ul>
            {(Object.keys(MATCH_CRITERIA) as MatchCriterion[]).map((k) => (
              <li key={k}><b>{MATCH_CRITERIA[k].label}</b> ({MATCH_CRITERIA[k].weight}%): {a.criteria[k].score} — {a.criteria[k].reason}</li>
            ))}
          </ul>
          <p><b>Matching skills:</b> {a.matchingSkills.join(', ') || '—'}</p>
          <p><b>Missing skills:</b> {a.missingSkills.join(', ') || '—'}</p>
          <p><b>Experience:</b> {a.experience}</p>
          <p><b>Location:</b> {a.locationFit}</p>
        </>
      )}
      {d && <details><summary>Full description</summary><p className="desc">{d.description}</p></details>}
    </details>
  );
}
