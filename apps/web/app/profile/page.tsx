'use client';

import type { Profile } from '@autoapply/shared';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { Nav } from '../nav';
import { SectionEditor } from './section-editor';
import { SECTIONS } from './spec';

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => api<Profile>('/profile').then(setProfile, (e: Error) => setError(e.message)), []);
  useEffect(() => void load(), [load]);

  return (
    <main className="wide">
      <Nav />
      <h1>Profile</h1>
      <p className="lead">Used for job matching and filling applications. Only verified sections count as confirmed facts.</p>
      {error && <p role="alert" className="error">{error}</p>}
      {profile
        ? SECTIONS.map((s) => (
            // key includes updatedAt so a resume "apply" elsewhere re-seeds the form
            <SectionEditor key={`${s.key}-${profile[s.key]?.updatedAt ?? 'new'}`} spec={s} saved={profile[s.key]} onSaved={load} />
          ))
        : !error && <><p className="sr-only" role="status">Loading…</p><div className="skeleton mt-4 h-64" /><div className="skeleton mt-4 h-64" /></>}
    </main>
  );
}
