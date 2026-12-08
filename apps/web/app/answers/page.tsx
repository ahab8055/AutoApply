'use client';

import { QUESTION_KEYS, type QuestionKey, type SavedAnswer, type SavedAnswerInput } from '@autoapply/shared';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { Nav } from '../nav';

type AnswerType = SavedAnswerInput['answer']['type'];
type Draft = { id?: string; questionKey: QuestionKey; question: string; type: AnswerType; value: string; options: string; verified: boolean; sensitive: boolean };

const blank: Draft = { questionKey: 'notice_period', question: QUESTION_KEYS.notice_period.label, type: 'text', value: '', options: '', verified: false, sensitive: false };

function toDraft(a: SavedAnswer): Draft {
  return {
    id: a.id, questionKey: a.questionKey, question: a.question, type: a.answer.type, verified: a.verified, sensitive: a.sensitive,
    value: String(a.answer.value), options: a.answer.type === 'select' ? a.answer.options.join('\n') : '',
  };
}

function toInput(d: Draft): SavedAnswerInput {
  const options = d.options.split('\n').map((s) => s.trim()).filter(Boolean);
  const answer =
    d.type === 'boolean' ? { type: d.type, value: d.value === 'true' }
    : d.type === 'number' ? { type: d.type, value: Number(d.value) }
    : d.type === 'select' ? { type: d.type, value: d.value, options }
    : { type: d.type, value: d.value };
  return { questionKey: d.questionKey, question: d.question, answer, verified: d.verified, sensitive: d.sensitive };
}

function display(a: SavedAnswer) {
  return a.answer.type === 'boolean' ? (a.answer.value ? 'Yes' : 'No') : String(a.answer.value);
}

export default function AnswersPage() {
  const [answers, setAnswers] = useState<SavedAnswer[]>([]);
  const [draft, setDraft] = useState<Draft>(blank);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(() => api<SavedAnswer[]>('/answers').then(setAnswers, (e: Error) => setMsg({ ok: false, text: e.message })), []);
  useEffect(() => void load(), [load]);

  // form sits above a long list: bring it into view, else Edit looks like it did nothing
  function edit(a: SavedAnswer) {
    setDraft(toDraft(a));
    setMsg(null);
    requestAnimationFrame(() => {
      document.getElementById('h-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      document.getElementById('val')?.focus({ preventScroll: true });
    });
  }

  const forcedSensitive = QUESTION_KEYS[draft.questionKey].sensitive;
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  async function save() {
    setMsg(null);
    try {
      await api(draft.id ? `/answers/${draft.id}` : '/answers', { method: draft.id ? 'PUT' : 'POST', body: JSON.stringify(toInput(draft)) });
      setDraft(blank);
      setMsg({ ok: true, text: 'Saved.' });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  }

  async function remove(a: SavedAnswer) {
    if (!window.confirm(`Delete the answer to "${a.question}"?`)) return;
    await api(`/answers/${a.id}`, { method: 'DELETE' }).then(load, (e: Error) => setMsg({ ok: false, text: e.message }));
  }

  async function forget(a: SavedAnswer, alias: string) {
    await api(`/answers/${a.id}/aliases`, { method: 'PUT', body: JSON.stringify({ aliases: a.aliases.filter((x) => x !== alias) }) }).then(load, (e: Error) => setMsg({ ok: false, text: e.message }));
  }

  return (
    <main className="wide">
      <Nav />
      <h1>Saved answers</h1>
      <p className="lead">Reused on application forms, also for questions worded differently that mean the same (listed under &ldquo;Also used for&rdquo;; remove a wrong match with ×). Sensitive answers (work authorization, visa, legal, demographic) are used once verified.</p>

      <section className="card" aria-labelledby="h-form">
        <h2 id="h-form">{draft.id ? 'Edit answer' : 'Add answer'}</h2>
        <div className="grid">
          <div>
            <label htmlFor="qk">Question type</label>
            <select id="qk" value={draft.questionKey} onChange={(e) => { const k = e.target.value as QuestionKey; set({ questionKey: k, question: QUESTION_KEYS[k].label }); }}>
              {Object.entries(QUESTION_KEYS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="at">Answer type</label>
            <select id="at" value={draft.type} onChange={(e) => set({ type: e.target.value as AnswerType, value: e.target.value === 'boolean' ? 'true' : '' })}>
              {['text', 'boolean', 'number', 'date', 'select'].map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
        </div>
        <label htmlFor="q">Question wording</label>
        <input id="q" value={draft.question} onChange={(e) => set({ question: e.target.value })} />
        {draft.type === 'select' && (
          <>
            <label htmlFor="opts">Options (one per line)</label>
            <textarea id="opts" value={draft.options} onChange={(e) => set({ options: e.target.value })} />
          </>
        )}
        <label htmlFor="val">Answer</label>
        {draft.type === 'boolean' ? (
          <select id="val" value={draft.value} onChange={(e) => set({ value: e.target.value })}><option value="true">Yes</option><option value="false">No</option></select>
        ) : draft.type === 'select' ? (
          <select id="val" value={draft.value} onChange={(e) => set({ value: e.target.value })}>
            <option value="">Choose…</option>
            {draft.options.split('\n').map((s) => s.trim()).filter(Boolean).map((o) => <option key={o}>{o}</option>)}
          </select>
        ) : (
          <input id="val" type={draft.type === 'number' ? 'number' : draft.type === 'date' ? 'date' : 'text'} value={draft.value} onChange={(e) => set({ value: e.target.value })} />
        )}
        <label className="check mt-3">
          <input type="checkbox" checked={draft.verified} onChange={(e) => set({ verified: e.target.checked })} /> Verified (I confirm this answer is accurate)
        </label>
        <label className="check mt-2">
          <input type="checkbox" checked={draft.sensitive || forcedSensitive} disabled={forcedSensitive} onChange={(e) => set({ sensitive: e.target.checked })} /> Sensitive
          {forcedSensitive && <span className="muted">(always sensitive for this question type)</span>}
        </label>
        <div className="row">
          <button type="button" onClick={save}>{draft.id ? 'Save changes' : 'Add answer'}</button>
          {draft.id && <button type="button" className="secondary" onClick={() => setDraft(blank)}>Cancel</button>}
          <p role="status" className={msg?.ok ? 'muted' : 'error'}>{msg?.text}</p>
        </div>
      </section>

      <section className="card">
        <h2>Your answers</h2>
        {answers.length === 0 ? <p className="empty">None yet. Answers you save in Review show up here.</p> : (
          <div className="table-wrap">
          <table>
            <thead><tr><th>Question</th><th>Answer</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {answers.map((a) => (
                <tr key={a.id}>
                  <td>
                    {a.question}<br /><span className="muted">{QUESTION_KEYS[a.questionKey].label}</span>
                    {a.aliases.length > 0 && (
                      <div className="muted mt-1 text-[13px]">
                        Also used for:
                        <ul>
                          {a.aliases.map((x, i) => (
                            <li key={`${i}-${x}`}>
                              {x}{' '}
                              <button type="button" className="secondary" aria-label={`Stop using this answer for "${x}"`} onClick={() => forget(a, x)}>×</button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </td>
                  <td>{display(a)}</td>
                  <td>
                    <span className={`badge ${a.verified ? 'ok' : 'warn'}`}>{a.verified ? 'Verified' : 'Unverified'}</span>{' '}
                    {a.sensitive && <span className="badge">Sensitive</span>}
                  </td>
                  <td className="row">
                    <button type="button" className="secondary" onClick={() => edit(a)}>Edit</button>
                    <button type="button" className="secondary" onClick={() => remove(a)}>Delete</button>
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
