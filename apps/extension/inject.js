// Content script (ADR 0017): puts an "AutoApply" button next to each external "Apply" link on LinkedIn, Indeed,
// CareerHound and YC (ADR 0020: YC's own Apply links, since YC jobs have no external one). Click = import that one job and let AutoApply apply (score gate skipped). Easy Apply / Indeed Apply
// jobs have no external link, so they get no button. Reads the page only; never clicks the site's own controls.
(() => {
  if (globalThis.__aaInject) return;
  globalThis.__aaInject = true;
  const host = location.hostname;
  const site = /(^|\.)linkedin\.com$/.test(host) ? 'linkedin' : /(^|\.)careerhound\.io$/.test(host) ? 'careerhound' : /(^|\.)(ycombinator|workatastartup)\.com$/.test(host) ? 'yc' : 'indeed';
  // YC job page has several Apply links → first only; listing cards (li) one each
  const ycApply = () => {
    const all = [...document.querySelectorAll('a[href]')].filter((a) => /^apply\b/i.test(a.textContent.trim()) && !a.closest('header, nav'));
    return all.filter((a, i) => a.closest('li') || i === all.findIndex((x) => !x.closest('li')));
  };
  const anchors = () =>
    site === 'linkedin'
      ? document.querySelectorAll('a[aria-label="Apply on company website"][href]')
      : site === 'indeed'
        ? document.querySelectorAll('a[href*="/applystart"], #applyButtonLinkContainer a[href]')
        : site === 'yc'
          ? ycApply()
          : [...document.querySelectorAll('article[data-job-id] a[href]')].filter((a) => a.textContent.trim() === 'Apply');

  function message(r) {
    if (r?.error) return `Error: ${r.error}`;
    const p = r?.picked;
    if (!p) return 'Not imported (job data incomplete)';
    if (p.application) return `Already in AutoApply: ${p.application.replace('_', ' ')}`;
    return p.supported ? 'Queued for auto-apply ✓' : 'Imported — this site can’t be auto-filled';
  }

  async function onClick(e, btn, a) {
    e.preventDefault();
    e.stopPropagation();
    // extension reloaded since this page loaded → content script is orphaned
    if (!globalThis.chrome?.runtime?.id) return void (btn.textContent = 'AutoApply was updated — refresh this page');
    btn.disabled = true;
    btn.textContent = 'Sending…';
    try {
      const { source, jobs } = globalThis.__aaJobs.scrape(location.href, document);
      const id = site === 'careerhound' ? a.closest('article')?.dataset.jobId : null;
      const li = site === 'yc' ? a.closest('li') : null;
      const job = site === 'yc' ? (jobs.find((j) => li?.querySelector(`a[href*="/jobs/${j.externalId}"]`)) ?? (jobs.length === 1 ? jobs[0] : null)) : jobs.find((j) => (id ? j.externalId === id : j.applyUrl));
      btn.textContent = job ? message(await chrome.runtime.sendMessage({ type: 'import-job', source, job })) : 'Could not read this job';
    } catch (err) {
      btn.textContent = `Error: ${err.message}`;
    }
    btn.disabled = false;
  }

  function add() {
    for (const a of anchors()) {
      if (a.dataset.aa) continue;
      a.dataset.aa = '1';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'AutoApply';
      btn.title = 'Import this job into AutoApply and apply automatically';
      btn.style.cssText = 'margin-left:8px;padding:4px 12px;border-radius:999px;border:0;background:#4f46e5;color:#fff;font:600 13px system-ui;cursor:pointer;white-space:nowrap';
      btn.addEventListener('click', (e) => onClick(e, btn, a));
      a.insertAdjacentElement('afterend', btn);
    }
  }

  add();
  // SPA pages re-render cards and the detail pane; debounce the rescan
  let t;
  new MutationObserver(() => (clearTimeout(t), (t = setTimeout(add, 300)))).observe(document.body, { childList: true, subtree: true });
})();
