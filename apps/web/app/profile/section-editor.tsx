'use client';

import type { ProfileSection } from '@autoapply/shared';
import { useState } from 'react';
import { api } from '../api';
import { clean, emptyOf, emptySection, type Field, type SectionSpec } from './spec';

type Obj = Record<string, unknown>;

function FieldInput({ f, value, onChange, id }: { f: Field; value: unknown; onChange: (v: unknown) => void; id: string }) {
  switch (f.kind) {
    case 'checkbox':
      return (
        <label className="check" htmlFor={id}>
          <input id={id} type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} /> {f.label}
        </label>
      );
    case 'multi':
      return (
        <fieldset style={{ border: 0, padding: 0, marginTop: 12 }}>
          <legend style={{ fontWeight: 500 }}>{f.label}</legend>
          <div className="row">
            {f.options.map(([v, l]) => {
              const arr = value as string[];
              return (
                <label key={v} className="check">
                  <input type="checkbox" checked={arr.includes(v)} onChange={(e) => onChange(e.target.checked ? [...arr, v] : arr.filter((x) => x !== v))} /> {l}
                </label>
              );
            })}
          </div>
        </fieldset>
      );
    default:
      return (
        <>
          <label htmlFor={id}>{f.label}{f.kind === 'list' && <span className="muted"> (one per line)</span>}</label>
          {f.kind === 'textarea' || f.kind === 'list' ? (
            <textarea
              id={id}
              value={f.kind === 'list' ? (value as string[]).join('\n') : (value as string)}
              onChange={(e) => onChange(f.kind === 'list' ? e.target.value.split('\n') : e.target.value)}
            />
          ) : (
            <input
              id={id}
              type={f.kind === 'number' ? 'number' : 'text'}
              min={f.kind === 'number' ? 0 : undefined}
              value={value === null ? '' : (value as string | number)}
              onChange={(e) => onChange(f.kind === 'number' ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value)}
            />
          )}
        </>
      );
  }
}

function Fields({ fields, obj, onChange, idPrefix }: { fields: Field[]; obj: Obj; onChange: (o: Obj) => void; idPrefix: string }) {
  return (
    <div className="grid">
      {fields.map((f) => (
        <div key={f.key} style={f.kind === 'textarea' || f.kind === 'list' || f.kind === 'multi' ? { gridColumn: '1 / -1' } : undefined}>
          <FieldInput f={f} id={`${idPrefix}-${f.key}`} value={obj[f.key]} onChange={(v) => onChange({ ...obj, [f.key]: v })} />
        </div>
      ))}
    </div>
  );
}

export function SectionEditor({ spec, saved, onSaved }: { spec: SectionSpec; saved?: ProfileSection; onSaved: () => void }) {
  const [data, setData] = useState<Obj>(() => ({ ...emptySection(spec), ...(saved?.data as Obj | undefined) }));
  const [verified, setVerified] = useState(saved?.verified ?? false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const items = (data.items ?? []) as Obj[];
  const setItems = (next: Obj[]) => setData({ ...data, items: next });

  async function save() {
    setBusy(true);
    setMsg(null);
    const payload = spec.itemFields ? { items: items.map((i) => clean(spec.itemFields!, i)) } : clean(spec.fields!, data);
    try {
      await api(`/profile/${spec.key}`, { method: 'PUT', body: JSON.stringify({ data: payload, verified }) });
      setMsg({ ok: true, text: 'Saved.' });
      onSaved();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
    setBusy(false);
  }

  return (
    <section className="card" aria-labelledby={`h-${spec.key}`}>
      <div className="row">
        <h2 id={`h-${spec.key}`} style={{ margin: 0 }}>{spec.title}</h2>
        {saved && (
          <span className={`badge ${saved.verified ? 'ok' : 'warn'}`}>
            {saved.verified ? 'Verified' : saved.source === 'resume' ? 'From resume, not verified' : 'Not verified'}
          </span>
        )}
      </div>

      {spec.itemFields ? (
        <>
          {items.map((item, i) => (
            <div className="item" key={i}>
              <Fields fields={spec.itemFields!} obj={item} idPrefix={`${spec.key}-${i}`} onChange={(o) => setItems(items.map((x, j) => (j === i ? o : x)))} />
              <button type="button" className="secondary" onClick={() => setItems(items.filter((_, j) => j !== i))}>Remove {spec.itemLabel}</button>
            </div>
          ))}
          <button type="button" className="secondary" onClick={() => setItems([...items, emptyOf(spec.itemFields!)])}>Add {spec.itemLabel}</button>
        </>
      ) : (
        <Fields fields={spec.fields!} obj={data} idPrefix={spec.key} onChange={setData} />
      )}

      <label className="check" style={{ marginTop: 16 }}>
        <input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} /> I confirm this section is accurate (verified)
      </label>
      <div className="row">
        <button type="button" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save section'}</button>
        <p role="status" className={msg?.ok ? 'muted' : 'error'}>{msg?.text}</p>
      </div>
    </section>
  );
}
