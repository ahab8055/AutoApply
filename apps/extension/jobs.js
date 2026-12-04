// Read-only scrape of the LinkedIn/Indeed page the user is looking at (ADR 0014). Runs only when the user clicks
// "Send jobs on this page": no crawling, no scrolling, no clicks (Invariant 7). Selectors drift: keep fallbacks.
(() => {
  if (globalThis.__aaJobs) return;
  const txt = (root, sels) => {
    for (const s of sels) {
      const t = root.querySelector(s)?.textContent?.replace(/\s+/g, ' ').trim();
      if (t) return t;
    }
    return '';
  };
  const desc = (doc, sels) => {
    for (const s of sels) {
      const t = doc.querySelector(s)?.innerText?.trim();
      if (t) return t.slice(0, 100_000);
    }
    return '';
  };

  function linkedin(url, doc) {
    const u = new URL(url);
    const openId = u.searchParams.get('currentJobId') ?? u.pathname.match(/\/jobs\/view\/(\d+)/)?.[1] ?? null;
    const openDesc = desc(doc, ['[componentkey^="JobDetails_AboutTheJob_"]', '.jobs-description__content', '#job-details', '.jobs-box__html-content', '.description__text']).replace(/^About the job\s*/i, '');
    // external apply = linkedin.com/safety/go/?url=<company site>; Easy Apply has no such link
    const go = doc.querySelector('a[aria-label="Apply on company website"][href]')?.href;
    const openApply = go ? (new URL(go).searchParams.get('url') ?? go) : '';
    const jobs = [];
    const seen = new Set();
    // 2026-11 layout (/jobs/search-results/): hashed classes, cards keyed "job-card-component-ref-<id>"; nested keys repeat → dedupe
    for (const card of doc.querySelectorAll('[componentkey^="job-card-component-ref-"]')) {
      const id = card.getAttribute('componentkey').match(/(\d+)$/)?.[1];
      const ps = [...card.querySelectorAll('p')];
      const tp = ps.find((p) => p.querySelector('span[aria-hidden="true"]'));
      const title = tp?.querySelector('span[aria-hidden="true"]')?.textContent.replace(/\s+/g, ' ').trim();
      const [company, location = ''] = ps.slice(ps.indexOf(tp) + 1).map((p) => p.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
      if (!id || seen.has(id) || !title || !company) continue;
      seen.add(id);
      jobs.push({ externalId: id, title, company, location, url: `https://www.linkedin.com/jobs/view/${id}/`, description: id === openId ? openDesc : '', applyUrl: id === openId ? openApply : '' });
    }
    if (jobs.length) return jobs;
    for (const card of doc.querySelectorAll('[data-occludable-job-id], [data-job-id], .job-card-container, .base-card')) {
      const id = card.getAttribute('data-occludable-job-id') || card.getAttribute('data-job-id') || card.querySelector('[data-job-id]')?.getAttribute('data-job-id') || card.querySelector('a[href*="/jobs/view/"]')?.href.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)/)?.[1];
      const title = txt(card, ['.job-card-list__title--link strong', '.job-card-list__title', '.job-card-container__link strong', 'a[href*="/jobs/view/"] strong', '.base-search-card__title', 'a[href*="/jobs/view/"]']);
      const company = txt(card, ['.artdeco-entity-lockup__subtitle', '.job-card-container__primary-description', '.job-card-container__company-name', '.base-search-card__subtitle']);
      if (!id || !title || !company) continue;
      jobs.push({
        externalId: id,
        title,
        company,
        location: txt(card, ['.job-card-container__metadata-wrapper li', '.artdeco-entity-lockup__caption', '.job-card-container__metadata-item', '.job-search-card__location']),
        url: `https://www.linkedin.com/jobs/view/${id}/`,
        description: id === openId ? openDesc : '',
        applyUrl: id === openId ? openApply : '',
      });
    }
    // single job page (/jobs/view/<id>) has no cards
    if (!jobs.length && openId) {
      const title = txt(doc, ['.job-details-jobs-unified-top-card__job-title', '.top-card-layout__title', 'h1']);
      const company = txt(doc, ['.job-details-jobs-unified-top-card__company-name', '.topcard__org-name-link', '.top-card-layout__second-subline a']);
      if (title && company) {
        jobs.push({ externalId: openId, title, company, location: txt(doc, ['.job-details-jobs-unified-top-card__primary-description-container .tvm__text', '.topcard__flavor--bullet']), url: `https://www.linkedin.com/jobs/view/${openId}/`, description: openDesc, applyUrl: openApply });
      }
    }
    return jobs;
  }

  function indeed(url, doc) {
    const u = new URL(url);
    // "Apply on company site" → indeed.com/applystart?jk=… (redirect; sw.js resolves it); first job open has no vjk
    const apply = doc.querySelector('#applyButtonLinkContainer a[href], a[href][aria-label*="company site" i], a[href*="/applystart"]')?.href ?? '';
    const openId = u.searchParams.get('vjk') ?? u.searchParams.get('jk') ?? (apply && new URL(apply).searchParams.get('jk'));
    const openDesc = desc(doc, ['#jobDescriptionText', '.simple-job-description-html', '.jobsearch-JobComponent-description']);
    const jobs = [];
    const seen = new Set();
    for (const a of doc.querySelectorAll('a[data-jk]')) {
      const id = a.getAttribute('data-jk');
      const card = a.closest('.job_seen_beacon, .result, li') ?? a;
      const title = a.querySelector('span[title]')?.getAttribute('title') || a.textContent.replace(/\s+/g, ' ').trim();
      const company = txt(card, ['[data-testid="company-name"]', '.companyName', '.company_location > div > span']);
      if (!id || seen.has(id) || !title || !company) continue;
      seen.add(id);
      jobs.push({
        externalId: id,
        title,
        company,
        location: txt(card, ['[data-testid="text-location"]', '.companyLocation']),
        url: `https://www.indeed.com/viewjob?jk=${id}`,
        description: id === openId ? openDesc : '',
        applyUrl: id === openId ? apply : '',
      });
    }
    if (!jobs.length && openId) {
      const title = txt(doc, ['[data-testid="jobsearch-JobInfoHeader-title"]', '.jobsearch-JobInfoHeader-title', 'h1']).replace(/\s*- job post$/i, '');
      const company = txt(doc, ['[data-testid="inlineHeader-companyName"]', '[data-company-name]', '.jobsearch-CompanyInfoContainer a']);
      if (title && company) jobs.push({ externalId: openId, title, company, location: txt(doc, ['[data-testid="inlineHeader-companyLocation"]', '[data-testid="job-location"]']), url: `https://www.indeed.com/viewjob?jk=${openId}`, description: openDesc, applyUrl: apply });
    }
    return jobs;
  }

  // careerhound.io/search (logged in): every card's Apply link goes straight to the company ATS
  function careerhound(_url, doc) {
    const jobs = [];
    for (const card of doc.querySelectorAll('article[data-job-id]')) {
      const a = card.querySelector('h3 a[href]');
      const apply = [...card.querySelectorAll('a[href]')].find((x) => x.textContent.trim() === 'Apply')?.href ?? '';
      const title = txt(card, ['h3']);
      const company = txt(card, ['p.truncate', 'p']);
      if (!a || !title || !company) continue;
      jobs.push({ externalId: card.dataset.jobId, title, company, location: '', url: a.href, description: txt(card, ['p.line-clamp-5']), applyUrl: apply });
    }
    return jobs;
  }

  // YC (ADR 0020): ycombinator.com/jobs* cards (li) + /companies/<co>/jobs/<id>-<slug> page (JSON-LD JobPosting);
  // workatastartup.com /jobs cards (whole card is the link) + /jobs/<id> page. Apply goes through YC login → import only.
  function yc(url, doc) {
    const u = new URL(url);
    const waas = /(^|\.)workatastartup\.com$/.test(u.hostname);
    const idOf = (href) => (waas ? href?.match(/\/jobs\/(\d+)/) : href?.match(/\/companies\/[^/]+\/jobs\/([A-Za-z0-9]+)/))?.[1];
    const abs = (href) => { const x = new URL(href, u.origin); x.search = ''; x.hash = ''; return x.href; };
    const clean = (s) => s?.replace(/\s+/g, ' ').trim() ?? '';
    const openId = idOf(u.pathname);
    if (openId) {
      let ld = {};
      for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
        try { const j = JSON.parse(s.textContent); if (j['@type'] === 'JobPosting') ld = j; } catch {}
      }
      const place = [ld.jobLocation ?? []].flat().map((p) => p.address?.addressLocality).filter(Boolean).join(' / ');
      const locLabel = [...doc.querySelectorAll('span')].find((s) => s.textContent.trim() === 'Location');
      const about = [...doc.querySelectorAll('h2')].find((h) => /about the role/i.test(h.textContent))?.parentElement;
      const ext = [...doc.querySelectorAll('a[href^="http"]')].find((a) => /apply/i.test(a.textContent) && !/(^|\.)(ycombinator|workatastartup)\.com$/.test(new URL(a.href).hostname));
      const job = {
        externalId: openId,
        title: clean(ld.title) || txt(doc, ['h1']),
        company: clean(ld.hiringOrganization?.name) || txt(doc, ['a[href^="/companies/"]']),
        location: place || clean(locLabel?.nextElementSibling?.textContent),
        url: abs(u.pathname),
        description: ([...doc.querySelectorAll('.prose')].map((e) => e.innerText.trim()).join('\n\n') || about?.innerText.trim() || '').slice(0, 100_000),
        applyUrl: ext?.href ?? '',
      };
      return job.title && job.company ? [job] : [];
    }
    const jobs = [];
    const seen = new Set();
    for (const a of doc.querySelectorAll('a[href*="/jobs/"]')) {
      const id = idOf(a.getAttribute('href'));
      if (!id || seen.has(id)) continue;
      const job = waas
        ? { title: txt(a, ['h3']), company: txt(a, ['p']), location: clean(a.querySelector('h3')?.nextElementSibling?.textContent) }
        : {
            title: clean(a.textContent),
            company: txt(a.closest('li') ?? a.parentElement, ['a[href^="/companies/"]:not([href*="/jobs/"]) span']).replace(/\s*\([A-Z]+\d+\)$/, ''),
            location: clean(a.nextElementSibling?.lastElementChild?.textContent),
          };
      if (!job.title || !job.company) continue;
      seen.add(id);
      jobs.push({ externalId: id, ...job, url: abs(a.getAttribute('href')), description: '', applyUrl: '' });
    }
    return jobs;
  }

  function scrape(url, doc) {
    const host = new URL(url).hostname;
    if (/(^|\.)linkedin\.com$/.test(host)) return { source: 'linkedin', jobs: linkedin(url, doc).slice(0, 100) };
    if (/(^|\.)indeed\.[a-z.]+$/.test(host)) return { source: 'indeed', jobs: indeed(url, doc).slice(0, 100) };
    if (/(^|\.)careerhound\.io$/.test(host)) return { source: 'careerhound', jobs: careerhound(url, doc).slice(0, 100) };
    if (/(^|\.)(ycombinator|workatastartup)\.com$/.test(host)) return { source: 'yc', jobs: yc(url, doc).slice(0, 100) };
    return { source: null, jobs: [] };
  }

  globalThis.__aaJobs = { scrape };
})();
