// Injected into the Greenhouse/Ashby apply tab by sw.js (ADR 0014). DOM port of the old Playwright worker (ADR 0009, 0011).
// Never bypasses a CAPTCHA: a challenge stops the run and hands the tab to the user.
// Reports to the service worker with messages (the SW may sleep during a slow, human-paced fill).
(() => {
  if (globalThis.__aaFill) return;

  const CONFIRM_TEXT = /thank(s| you) for (applying|your application)|application (has been |was )?(successfully )?(submitted|received)|we('ve| have) received your application/i;
  const isConfirmation = (url, text) => /\/confirmation\b/.test(url) || CONFIRM_TEXT.test(text);
  const esc = (s) => s.replace(/"/g, '\\"');
  const norm = (s) => (s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const visible = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';

  /** A visible challenge (the invisible reCAPTCHA badge alone is not one) or an emailed security code. */
  function challenge() {
    for (const f of document.querySelectorAll('iframe[src*="recaptcha"][src*="bframe"], iframe[src*="hcaptcha"][src*="challenge"], iframe[title*="challenge" i]')) {
      if (visible(f)) return 'CAPTCHA';
    }
    if (visible(document.querySelector('[id*="security_code" i], [name*="security_code" i]'))) return 'security code';
    // Ashby shows this after a low reCAPTCHA score instead of a challenge
    if (/flagged as possible spam/i.test(document.body?.innerText ?? '')) return 'spam check';
    return null;
  }

  // ---- human pacing: real-looking timing between and within fields. o.fast (tests) = no waits ----
  let fast = false;
  const sleep = (ms) => new Promise((r) => setTimeout(r, fast ? 0 : ms));
  const rand = (a, b) => a + Math.random() * (b - a);
  const pause = (a, b) => sleep(rand(a, b));

  async function waitFor(fn, ms, step = 250) {
    const end = Date.now() + ms;
    for (;;) {
      const v = fn();
      if (v) return v;
      if (Date.now() > end) return null;
      await new Promise((r) => setTimeout(r, step));
    }
  }

  async function approach(el) {
    el.scrollIntoView({ behavior: fast ? 'auto' : 'smooth', block: 'center' });
    await pause(400, 1100);
    for (const t of ['pointerover', 'mouseover', 'mousemove']) el.dispatchEvent(new MouseEvent(t, { bubbles: true }));
    el.focus();
  }

  /** React-controlled inputs ignore `el.value =`; use the native setter, then fire input. */
  function setValue(el, v) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }

  async function type(el, text, keepFocus = false) {
    await approach(el);
    setValue(el, '');
    // long answers go in word-sized chunks; short ones key by key. Hidden (pinned background) tab: Chrome runs timers
    // at most once a second (and once a minute after 5 min), so type in 3 chunks there to finish in time.
    const chunks = document.hidden ? (text.match(new RegExp(`[^]{1,${Math.ceil(text.length / 3) || 1}}`, 'g')) ?? [text]) : text.length > 200 ? (text.match(/\S+\s*|\s+/g) ?? [text]) : [...text];
    let cur = '';
    for (const c of chunks) {
      el.dispatchEvent(new KeyboardEvent('keydown', { key: c.slice(-1), bubbles: true }));
      cur += c;
      setValue(el, cur);
      el.dispatchEvent(new KeyboardEvent('keyup', { key: c.slice(-1), bubbles: true }));
      await pause(c.length > 1 ? 120 : 45, c.length > 1 ? 350 : 160);
    }
    el.dispatchEvent(new Event('change', { bubbles: true }));
    await pause(150, 500);
    // comboboxes (react-select) clear the typed text on blur → their search results would vanish
    if (!keepFocus) el.blur();
  }

  function click(el) {
    for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true }));
    el.click();
  }

  /** Type into a combobox and click the option `match` accepts. Throws when none shows up (never guesses). */
  async function pickFromList(input, text, match, ms = 6000) {
    await type(input, text, true);
    input.focus();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    // only this combobox's own list: Greenhouse keeps the phone country list (role=option too) in the page
    const scope = () => document.getElementById(input.getAttribute('aria-controls') ?? '') ?? document;
    const opt = await waitFor(() => [...scope().querySelectorAll('[role="option"]')].find((o) => visible(o) && match(o.textContent.trim())), fast ? 1500 : ms);
    if (!opt) throw new Error(`no option "${text}"`);
    await pause(300, 900);
    click(opt);
  }

  function setFile(input, p) {
    const bytes = Uint8Array.from(atob(p.resume.base64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], p.resume.filename, { type: p.resume.mimeType }));
    input.files = dt.files;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  const optionLabel = (f, val) => {
    const l = f.options.find((x) => x.value === val)?.label;
    if (!l) throw new Error(`unknown option ${val}`);
    return l;
  };
  // profile "Lahore, Pakistan" vs option "Lahore, Punjab, Pakistan": same city (first part), every other part named
  const place = (v) => {
    const [city, ...rest] = String(v).split(',').map(norm);
    return (t) => norm(t.split(',')[0]) === city && rest.every((x) => norm(t).includes(x));
  };
  const pickPlace = (input, v) => pickFromList(input, String(v).split(',')[0].trim(), place(v), 8000);
  const exact = (l) => (t) => norm(t) === norm(l);

  // ---- Greenhouse hosted board (job-boards.greenhouse.io) ----
  const ghId = (name) => (name.startsWith('demographic_') ? name.slice('demographic_'.length) : name === 'location' ? 'candidate-location' : name);
  const ghEl = (name) => document.querySelector(`[id="${esc(ghId(name))}"]`);
  // paste-text box (e.g. cover_letter_text) exists only after its "Enter manually" button is clicked
  const ghReveal = (name) => (name.endsWith('_text') ? document.querySelector(`[data-testid="${esc(name.replace(/_text$/, '-text'))}"]`) : null);
  const greenhouse = {
    ready: '#application-form',
    submit: '#application-form button[type=submit]',
    present: (f) => !!(ghEl(f.name) ?? ghReveal(f.name)),
    async fill(f, v, p) {
      if (!ghEl(f.name) && v !== undefined && ghReveal(f.name)) {
        await approach(ghReveal(f.name));
        click(ghReveal(f.name));
        if (!(await waitFor(() => ghEl(f.name), 5000))) throw new Error('text box did not open');
      }
      const el = ghEl(f.name);
      if (f.type === 'file') {
        if (f.name === 'resume') setFile(el, p);
        return;
      }
      if (v === undefined) return;
      if (f.name === 'location') return pickPlace(el, v);
      if (f.type === 'select' || f.type === 'multiselect') {
        for (const val of Array.isArray(v) ? v : [v]) {
          const l = optionLabel(f, val);
          await pickFromList(el, l, exact(l));
        }
        return;
      }
      await type(el, Array.isArray(v) ? v.join(', ') : v);
    },
    emptyRequired() {
      const out = [];
      for (const el of document.querySelectorAll('#application-form [aria-required="true"][id]')) {
        const label = (el.getAttribute('aria-label') || document.getElementById(`${el.id}-label`)?.textContent?.trim() || el.id).replace(/\s*\*\s*$/, '');
        if (el.getAttribute('role') === 'combobox') {
          const control = el.closest('.select__control') ?? el.closest('[class*="control"]');
          if (!control?.querySelector('[class*="single-value"], [class*="multi-value"]')) out.push(label);
        } else if (!el.value.trim()) out.push(label);
      }
      return out;
    },
    /** what the user put into a field (for answer capture) */
    read(f) {
      const el = ghEl(f.name);
      if (!el) return '';
      if (el.getAttribute('role') === 'combobox') {
        const control = el.closest('.select__control') ?? el.closest('[class*="control"]');
        return control?.querySelector('[class*="single-value"]')?.textContent?.trim() ?? '';
      }
      return el.value?.trim() ?? '';
    },
  };

  // ---- Ashby hosted form (jobs.ashbyhq.com/{org}/{id}/application) ----
  const ASHBY_SYSTEM = { full_name: '_systemfield_name', email: '_systemfield_email', resume: '_systemfield_resume', location: '_systemfield_location' };
  const ashbyBox = (name) => document.querySelector(`[data-field-path="${esc(ASHBY_SYSTEM[name] ?? name)}"]`);
  async function ashbyChoose(box, label) {
    const yesNo = box.querySelector(`button[data-option="${esc(label.toLowerCase())}"]`);
    if (yesNo) {
      await approach(yesNo);
      return click(yesNo);
    }
    const lab = [...box.querySelectorAll('label')].find((l) => norm(l.textContent) === norm(label));
    const input = lab && (lab.control ?? lab.querySelector('input'));
    if (input) {
      await approach(input);
      if (!input.checked) click(input);
      return;
    }
    const combo = box.querySelector('input[role="combobox"], input:not([type])');
    if (!combo) throw new Error(`no option "${label}"`);
    await pickFromList(combo, label, exact(label));
  }
  const ashby = {
    ready: '.ashby-application-form-field-entry',
    submit: 'button.ashby-application-form-submit-button',
    present: (f) => !!ashbyBox(f.name),
    async fill(f, v, p) {
      const box = ashbyBox(f.name);
      if (f.type === 'file') {
        if (f.name === 'resume') setFile(box.querySelector('input[type=file]'), p);
        return;
      }
      if (v === undefined) return;
      if (f.type === 'select' || f.type === 'multiselect') {
        for (const val of Array.isArray(v) ? v : [v]) await ashbyChoose(box, optionLabel(f, val));
        return;
      }
      const input = box.querySelector('input:not([type=file]):not([type=checkbox]), textarea');
      if (f.name === 'location') return pickPlace(input, v);
      await type(input, Array.isArray(v) ? v.join(', ') : v);
    },
    emptyRequired() {
      const out = [];
      for (const e of document.querySelectorAll('.ashby-application-form-field-entry')) {
        const label = e.querySelector('label, .ashby-application-form-question-title');
        if (!label || !/_required/.test(label.className)) continue;
        const filled =
          [...e.querySelectorAll('input:not([type=file]):not([type=checkbox]):not([type=radio]), textarea')].some((i) => i.value.trim()) ||
          [...e.querySelectorAll('input[type=checkbox], input[type=radio]')].some((i) => i.checked) ||
          !!e.querySelector('button[aria-pressed="true"]') ||
          [...e.querySelectorAll('input[type=file]')].some((i) => (i.files?.length ?? 0) > 0);
        if (!filled) out.push((label.textContent ?? '').replace(/\s*\*\s*$/, '').trim());
      }
      return out;
    },
    read(f) {
      const box = ashbyBox(f.name);
      if (!box) return '';
      const pressed = box.querySelector('button[aria-pressed="true"]');
      if (pressed) return pressed.textContent.trim();
      const checked = box.querySelector('input[type=radio]:checked');
      if (checked) return (checked.labels?.[0]?.textContent ?? '').trim();
      return box.querySelector('input:not([type=file]):not([type=checkbox]):not([type=radio]), textarea')?.value?.trim() ?? '';
    },
  };

  /**
   * Fill → (submit | handoff). Never throws. Messages to the SW (o.send):
   * - {type:'clicked'} the moment the form is submitted by us or the user (point of no return, Invariant 6)
   * - {type:'answers', answers} what the user typed into fields we had no value for (saved for reuse)
   * - {type:'fill-done', outcome?, handoff?, detail} end of the fill phase
   */
  async function run(p, o = {}) {
    fast = !!o.fast;
    // extension reloaded/updated mid-fill → this script is orphaned (chrome.runtime gone): nobody would see the result
    const alive = () => !!o.send || !!globalThis.chrome?.runtime?.id;
    const send = o.send ?? ((m) => alive() && chrome.runtime.sendMessage({ ...m, attemptId: p.attemptId }).catch(() => {}));
    const orphaned = { outcome: 'needs_user', detail: 'Extension was reloaded; stopped before submitting' };
    const form = p.ats === 'ashby' ? ashby : greenhouse;
    const done = (m) => (send({ type: 'fill-done', ...m }), m);

    // user submits during handoff count too; their own answers get recorded
    const capture = [...p.fields].filter((f) => !(f.name in p.values) && ['text', 'textarea', 'select'].includes(f.type));
    let marked = false;
    const mark = () => {
      if (marked) return;
      marked = true;
      send({ type: 'clicked' });
      const answers = capture.map((f) => ({ fieldName: f.name, value: form.read(f) })).filter((a) => a.value);
      if (answers.length) send({ type: 'answers', answers });
    };
    document.addEventListener('submit', mark, true);
    document.addEventListener('click', (e) => e.target?.closest?.(form.submit) && mark(), true);

    try {
      if (!(await waitFor(() => document.querySelector(form.ready), o.readyMs ?? 10 * 60_000, 500))) return done({ outcome: 'needs_user', detail: 'Form never loaded' });
      await pause(4000, 9000); // "reading" the posting first

      // ADR 0007 consequence: the live form must still match what the user reviewed
      const missing = p.fields.filter((f) => (f.required || f.name in p.values || f.name === 'resume') && !form.present(f)).map((f) => f.label);
      if (missing.length) return done({ outcome: 'needs_user', detail: `Form changed since review; not found: ${missing.join(', ')}` });

      const problems = [];
      for (const f of p.fields) {
        try {
          await form.fill(f, p.values[f.name], p);
        } catch (e) {
          problems.push(`${f.label}: ${String(e?.message ?? e).split('\n')[0]}`);
        }
        if (p.values[f.name] !== undefined || f.type === 'file') await pause(700, 2200);
        if (!alive()) return orphaned;
      }
      const blockers = [...problems, ...form.emptyRequired().map((l) => `${l}: required, no value`)];
      const ch = challenge();
      if (blockers.length || ch || o.submit === false) return done({ handoff: true, detail: ch ?? (blockers.join('; ') || 'review before submitting') });

      await pause(3000, 8000); // look it over before submitting
      if (challenge()) return done({ handoff: true, detail: challenge() });
      const btn = document.querySelector(form.submit);
      await approach(btn);
      if (!alive()) return orphaned; // never submit unseen; the API sweep later flags the stuck attempt
      mark();
      click(btn);
      return done({ submitted: true, detail: 'Submit clicked' });
    } catch (e) {
      return done({ outcome: marked ? 'uncertain' : 'needs_user', detail: `Browser error: ${String(e?.message ?? e).split('\n')[0]}` });
    }
  }

  /** Polled by the SW after the fill: confirmation page, or a challenge popping up after submit. */
  function check() {
    const text = document.body?.innerText ?? '';
    const m = text.match(CONFIRM_TEXT);
    return {
      confirmed: isConfirmation(location.href, text),
      confirmation: m ? text.slice(Math.max(0, m.index - 100), m.index + 300).trim() : location.href,
      challenge: challenge(),
    };
  }

  globalThis.__aaFill = { run, check, isConfirmation, ghId, challenge, place, pickPlace };
})();
