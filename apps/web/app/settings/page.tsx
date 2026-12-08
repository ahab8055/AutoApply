'use client';

import { useState } from 'react';
import { api } from '../api';
import { Nav } from '../nav';

/** PRD §8.5: export + delete. Automation controls live on /automation. */
export default function SettingsPage() {
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const del = () => {
    setBusy(true);
    setErr('');
    api('/account/delete', { method: 'POST', body: JSON.stringify({ password: pw }) })
      .then(() => (window.location.href = '/login'))
      .catch((e: Error) => setErr(e.message))
      .finally(() => setBusy(false));
  };

  return (
    <main>
      <Nav />
      <h1>Settings</h1>
      <section className="card" aria-labelledby="h-export">
        <h2 id="h-export">Export your data</h2>
        <p className="muted">One JSON file: profile, resumes (files included), saved answers, jobs, matches, tailored resumes, applications with timelines, notifications. Your password is never included.</p>
        <a href="/api/account/export" download className="btn">Download export</a>
      </section>
      <section className="card border-error" aria-labelledby="h-delete">
        <h2 id="h-delete" className="error">Delete account</h2>
        <p>Permanently deletes your account and <b>all</b> data and resume files. This cannot be undone. Download an export first. Backups in ~/AutoApply-backups are not touched.</p>
        <label htmlFor="d-pw">Password</label>
        <input id="d-pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        <label htmlFor="d-confirm">Type DELETE to confirm</label>
        <input id="d-confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        {err && <p className="error" role="alert">{err}</p>}
        <button type="button" className="danger" onClick={del} disabled={busy || !pw || confirm !== 'DELETE'}>Delete everything</button>
      </section>
    </main>
  );
}
