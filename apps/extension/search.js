// Popup "Search jobs" (ADR 0018): saved filters → result-page URLs on LinkedIn / Indeed / CareerHound / YC. Only opens a
// page the user could type themselves; the inline AutoApply button (inject.js) does the rest. Param codes checked
// live 2026-11-27 (see Gotchas); sites change them without notice.
(() => {
  const DAYS = { 1: '1-day-ago', 3: '3-days-ago', 7: '1-week-ago', 14: '2-weeks-ago' };
  const LI = {
    mode: { onsite: '1', remote: '2', hybrid: '3' },
    level: { internship: '1', entry: '2', associate: '3', 'mid-senior': '4', director: '5', executive: '6' },
    type: { full_time: 'F', part_time: 'P', contract: 'C', freelance: 'C' },
  };
  const IN = {
    level: { internship: 'ENTRY_LEVEL', entry: 'ENTRY_LEVEL', associate: 'MID_LEVEL', 'mid-senior': 'SENIOR_LEVEL', director: 'SENIOR_LEVEL', executive: 'SENIOR_LEVEL' },
    type: { full_time: 'fulltime', part_time: 'parttime', contract: 'contract', freelance: 'contract' },
  };
  // Indeed is one site per country: www.indeed.com (US) with l=Pakistan finds nothing → pick the country's own domain
  const IN_HOST = {
    pakistan: 'pk', india: 'in', 'united kingdom': 'uk', uk: 'uk', canada: 'ca', australia: 'au', germany: 'de', france: 'fr',
    netherlands: 'nl', ireland: 'ie', 'united arab emirates': 'ae', uae: 'ae', 'saudi arabia': 'sa', qatar: 'qa', singapore: 'sg',
    malaysia: 'malaysia', philippines: 'ph', spain: 'es', italy: 'it', poland: 'pl', sweden: 'se', switzerland: 'ch',
    'new zealand': 'nz', 'south africa': 'za', egypt: 'eg', turkey: 'tr', brazil: 'br', mexico: 'mx', japan: 'jp',
  };
  const indeedHost = (loc) => {
    const parts = (loc ?? '').toLowerCase().split(',').map((s) => s.trim());
    const cc = parts.map((s) => IN_HOST[s]).find(Boolean);
    return { host: cc ? `${cc}.indeed.com` : 'www.indeed.com', countryOnly: !!cc && parts.length === 1 };
  };
  const CH = {
    mode: { onsite: ['on-site'], hybrid: ['hybrid'], remote: ['remote-ok', 'remote-solely'] },
    level: { internship: '0-to-2', entry: '0-to-2', associate: '2-to-5', 'mid-senior': '5-to-10', director: '10-plus', executive: '10-plus' },
    type: { full_time: 'full-time', part_time: 'part-time', contract: 'contractor', freelance: 'contractor' },
  };
  // YC /jobs filters by role only (?role=…, checked live 2026-12-02): guessed from keywords, first match wins
  const YC_ROLE = [
    [/\bdesign|\bui\b|\bux\b/i, 'design'],
    [/\bproduct (manager|owner|lead)|\bpm\b/i, 'product'],
    [/engineer|developer|software|programmer|devops|\bsre\b|full.?stack|back.?end|front.?end|\bml\b|\bai\b/i, 'eng'],
    [/scien|research/i, 'science'],
    [/sales|account exec/i, 'sales'],
    [/marketing|growth/i, 'marketing'],
    [/support|customer success/i, 'support'],
    [/operations|\bops\b/i, 'operations'],
    [/recruit|talent/i, 'recruiting'],
    [/financ|accountant|accounting/i, 'finance'],
    [/legal|counsel/i, 'legal'],
  ];
  const map = (vals, table) => [...new Set((vals ?? []).flatMap((v) => table[v] ?? []))];

  function urls(p) {
    const set = (u, k, v) => v && u.searchParams.set(k, v);
    const li = new URL('https://www.linkedin.com/jobs/search/');
    set(li, 'keywords', p.keywords?.trim());
    set(li, 'location', p.location?.trim());
    set(li, 'f_WT', map(p.workModes, LI.mode).join(','));
    set(li, 'f_TPR', p.posted ? `r${Number(p.posted) * 86400}` : '');
    set(li, 'f_E', map(p.seniority, LI.level).join(','));
    set(li, 'f_JT', map(p.jobTypes, LI.type).join(','));

    const { host, countryOnly } = indeedHost(p.location);
    const ind = new URL(`https://${host}/jobs`);
    set(ind, 'q', p.keywords?.trim());
    set(ind, 'l', countryOnly ? '' : p.location?.trim()); // country domain already = whole country
    set(ind, 'fromage', p.posted);
    // shortcut: Indeed takes one job type / level per URL; explvl works on www only (ignored on pk, 2026-12-02); hybrid has no code
    set(ind, 'jt', map(p.jobTypes, IN.type)[0]);
    set(ind, 'explvl', map(p.seniority, IN.level)[0]);
    // remotejob uuid works on www + pk; old sc=0kf:attr(DSQF7) returned 0 jobs on pk (2026-12-02)
    set(ind, 'remotejob', p.workModes?.includes('remote') ? '032b3046-06a3-4876-8dfd-474eb5e7ed11' : '');

    // shortcut: CareerHound location needs its internal geo id (location=country:<id>) → not sent; pick it on the page
    const ch = new URL('https://www.careerhound.io/search');
    set(ch, 'q', p.keywords?.trim());
    set(ch, 'date-posted', DAYS[p.posted]);
    for (const v of map(p.workModes, CH.mode)) ch.searchParams.append('work-arrangement', v);
    for (const v of map(p.seniority, CH.level)) ch.searchParams.append('experience-level', v);
    for (const v of map(p.jobTypes, CH.type)) ch.searchParams.append('employment-type', v);

    // shortcut: YC's job list (workatastartup.com/jobs) has only a role filter → location/mode/level/type not sent
    const yc = new URL('https://www.workatastartup.com/jobs');
    set(yc, 'role', YC_ROLE.find(([re]) => re.test(p.keywords ?? ''))?.[1]);

    return { linkedin: li.href, indeed: ind.href, careerhound: ch.href, yc: yc.href };
  }

  globalThis.__aaSearch = { urls };
})();
