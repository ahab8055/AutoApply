import type { TailoredResume } from '@autoapply/shared';

/**
 * Tailored resume → text PDF laid out like the user's master resume (2026-11-25): centered navy name, subtitle and
 * "•"-separated contact line; navy caps section headings over a rule; skills as "Category: list" rows;
 * "Title | Company" with dates right-aligned in italics; projects as name — link, italic tech line, description.
 * Hand-written PDF with built-in Helvetica fonts: no dependency, real selectable text for ATS parsers.
 * shortcut: WinAnsi only (other scripts become "?"); upgrade to pdfkit + an embedded font for non-Latin text.
 */

type Font = 'R' | 'B' | 'I';
type Rgb = [number, number, number];
type Run = { text: string; font?: Font; color?: Rgb; link?: string };

const NAVY: Rgb = [0.12, 0.22, 0.39];
const SLATE: Rgb = [0.27, 0.33, 0.42];
const GREY: Rgb = [0.4, 0.4, 0.4];
const INK: Rgb = [0.1, 0.1, 0.1];
const LINK: Rgb = [0.02, 0.27, 0.76];

const PAGE_W = 595; // A4
const PAGE_H = 842;
const MX = 46;
const MY = 44;
const W = PAGE_W - 2 * MX;

// Helvetica / Helvetica-Bold AFM widths for ASCII 32..126 (Oblique = Regular)
const REG = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584]; // prettier-ignore
const BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584]; // prettier-ignore
const EXTRA: Record<string, [number, number]> = { '–': [556, 556], '—': [1000, 1000], '•': [350, 350], '·': [278, 278], '‘': [222, 278], '’': [222, 278], '“': [333, 500], '”': [333, 500], '…': [1000, 1000], '€': [556, 556] };
const WIN: Record<string, number> = { '–': 0x96, '—': 0x97, '•': 0x95, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '…': 0x85, '€': 0x80 };

/** dashes/spaces copied from PDFs (non-breaking hyphen, minus, thin spaces) → WinAnsi equivalents */
const plain = (t: string) => t.replace(/[\u2010\u2011\u2212]/g, '-').replace(/[\u2002-\u200a\u202f]/g, ' ').replace(/[\u200b\u2060\ufeff]/g, '');

function width(text: string, font: Font, size: number) {
  let w = 0;
  for (const ch of plain(text)) {
    const c = ch.codePointAt(0)!;
    const t = font === 'B' ? BOLD : REG;
    w += c >= 32 && c <= 126 ? t[c - 32] : (EXTRA[ch]?.[font === 'B' ? 1 : 0] ?? 556);
  }
  return (w * size) / 1000;
}

function hex(s: string) {
  let out = '';
  for (const ch of plain(s)) out += (WIN[ch] ?? (ch.codePointAt(0)! < 256 ? ch.codePointAt(0)! : 0x3f)).toString(16).padStart(2, '0');
  return `<${out}>`;
}

const FONT = { R: 'F1', B: 'F2', I: 'F3' } as const;
const rgb = (c: Rgb) => c.map((x) => x.toFixed(3)).join(' ');
const dates = (a: string, b: string) => [a, b].filter(Boolean).join(' – ');
const bare = (u: string) => u.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '');
const href = (u: string) => (/^https?:\/\//i.test(u) ? u : `https://${u}`);
const isLink = (x: string) => /^(https?:\/\/|www\.)|\.[a-z]{2,}\//i.test(x) && !x.includes('@');

class Doc {
  pages: { ops: string[]; links: { rect: number[]; uri: string }[] }[] = [];
  y = 0;
  constructor() {
    this.page();
  }
  page() {
    this.pages.push({ ops: [], links: [] });
    this.y = PAGE_H - MY;
  }
  get cur() {
    return this.pages[this.pages.length - 1];
  }
  need(h: number) {
    if (this.y - h < MY) this.page();
  }
  gap(h: number) {
    this.y -= h;
  }
  /** draw runs at x on the current baseline */
  draw(runs: Run[], size: number, x: number, base: number) {
    for (const r of runs) {
      if (!r.text) continue;
      const w = width(r.text, r.font ?? 'R', size);
      this.cur.ops.push(`BT ${rgb(r.color ?? INK)} rg /${FONT[r.font ?? 'R']} ${size} Tf ${x.toFixed(2)} ${base.toFixed(2)} Td ${hex(r.text)} Tj ET`);
      if (r.link) {
        this.cur.ops.push(`${rgb(r.color ?? LINK)} RG 0.5 w ${x.toFixed(2)} ${(base - 1.5).toFixed(2)} m ${(x + w).toFixed(2)} ${(base - 1.5).toFixed(2)} l S`);
        this.cur.links.push({ rect: [x, base - 3, x + w, base + size], uri: r.link });
      }
      x += w;
    }
  }
  /** wrapped paragraph; `right` = runs right-aligned on the first line (dates) */
  para(runs: Run[], o: { size?: number; indent?: number; align?: 'left' | 'center'; lead?: number; right?: Run[]; bullet?: boolean } = {}) {
    const size = o.size ?? 9.2;
    const lead = o.lead ?? size * 1.32;
    const indent = o.indent ?? 0;
    const rightW = o.right ? o.right.reduce((a, r) => a + width(r.text, r.font ?? 'R', size), 0) + 12 : 0;
    const lines = wrap(runs, size, (i) => W - indent - (i === 0 ? rightW : 0));
    lines.forEach((line, i) => {
      this.need(lead);
      this.y -= lead;
      const lw = line.reduce((a, r) => a + width(r.text, r.font ?? 'R', size), 0);
      const x = o.align === 'center' ? MX + (W - lw) / 2 : MX + indent;
      if (o.bullet && i === 0) this.draw([{ text: '•', color: INK }], size, MX + indent - 11, this.y);
      this.draw(line, size, x, this.y);
      if (i === 0 && o.right) this.draw(o.right, size, MX + W - (rightW - 12), this.y);
    });
  }
  rule(color: Rgb, w = 0.9) {
    this.cur.ops.push(`${rgb(color)} RG ${w} w ${MX} ${this.y.toFixed(2)} m ${MX + W} ${this.y.toFixed(2)} l S`);
  }
  heading(t: string) {
    this.need(80); // keep a heading with the start of its first entry
    this.gap(10);
    this.para([{ text: t.toUpperCase(), font: 'B', color: NAVY }], { size: 9.5 });
    this.gap(4);
    this.rule(NAVY);
    this.gap(5);
  }
}

/** Word-wrap runs; maxW(i) = available width for line i. Links stay whole. */
function wrap(runs: Run[], size: number, maxW: (i: number) => number) {
  const lines: Run[][] = [[]];
  let used = 0;
  for (const run of runs) {
    for (const word of run.link ? [run.text] : run.text.split(/(?<=\s)/)) {
      if (!word) continue;
      const w = width(word, run.font ?? 'R', size);
      if (used + w > maxW(lines.length - 1) && used > 0) {
        lines.push([]);
        used = 0;
        if (!word.trim()) continue;
      }
      const line = lines[lines.length - 1];
      const last = line[line.length - 1];
      if (last && !last.link && !run.link && last.font === run.font && last.color === run.color) last.text += word;
      else line.push({ ...run, text: word });
      used += w;
    }
  }
  // trailing spaces would shift centered text
  for (const l of lines) if (l.length) l[l.length - 1] = { ...l[l.length - 1], text: l[l.length - 1].text.trimEnd() };
  return lines.filter((l) => l.length);
}

function layout(r: TailoredResume) {
  const d = new Doc();
  d.para([{ text: r.name.toUpperCase(), font: 'B', color: NAVY }], { size: 20, align: 'center', lead: 22 });
  if (r.title) (d.gap(3), d.para([{ text: r.title, color: SLATE }], { size: 11.5, align: 'center' }));
  if (r.contact.length) {
    d.gap(2);
    const runs: Run[] = [];
    r.contact.forEach((c, i) => {
      if (i) runs.push({ text: '  •  ', color: GREY });
      runs.push(isLink(c) ? { text: bare(c), color: LINK, link: href(c) } : { text: c, color: GREY });
    });
    d.para(runs, { size: 8.5, align: 'center' });
  }
  d.gap(7);
  d.rule(NAVY, 1.2);

  if (r.summary) (d.heading('Professional Summary'), d.para([{ text: r.summary }]));

  const groups = r.skillGroups?.length ? r.skillGroups : r.skills.length ? [{ category: 'Skills', skills: r.skills }] : [];
  if (groups.length) {
    d.heading('Technical Skills');
    const labelW = Math.min(130, Math.max(...groups.map((g) => width(`${g.category}:`, 'B', 9.2))) + 14);
    for (const g of groups) {
      d.need(13);
      const top = d.y;
      d.draw([{ text: `${g.category}:`, font: 'B', color: NAVY }], 9.2, MX, top - 9.2 * 1.32);
      d.para([{ text: g.skills.join(', ') }], { indent: labelW });
      if (d.y > top - 9.2 * 1.32) d.y = top - 9.2 * 1.32;
    }
  }

  if (r.experience.length) {
    d.heading('Professional Experience');
    r.experience.forEach((e, i) => {
      if (i) d.gap(5);
      d.need(30);
      d.para([{ text: e.title, font: 'B' }, { text: '  |  ', color: GREY }, { text: e.company, color: SLATE }, ...(e.location ? [{ text: `  ·  ${e.location}`, color: GREY }] : [])], {
        size: 10,
        right: [{ text: dates(e.startDate, e.endDate), font: 'I', color: GREY }],
      });
      for (const h of e.highlights) (d.gap(1), d.para([{ text: h }], { indent: 22, bullet: true }));
    });
  }

  if (r.projects.length) {
    d.heading('Selected Projects');
    r.projects.forEach((p, i) => {
      if (i) d.gap(5);
      d.need(30);
      d.para([{ text: p.name, font: 'B' }, ...(p.url ? [{ text: '  —  ', color: GREY }, { text: bare(p.url), color: LINK, link: href(p.url) }] : [])], { size: 10 });
      if (p.technologies.length) d.para([{ text: p.technologies.join(', '), font: 'I', color: GREY }], { size: 9 });
      if (p.description) d.para([{ text: p.description }]);
    });
  }

  if (r.education.length) {
    d.heading('Education');
    r.education.forEach((e, i) => {
      if (i) d.gap(4);
      d.para([{ text: [e.degree, e.field].filter(Boolean).join(', ') || e.institution, font: 'B' }], { size: 10 });
      const sub = [e.degree || e.field ? e.institution : '', dates(e.startDate, e.endDate)].filter(Boolean).join('  •  ');
      if (sub) d.para([{ text: sub, color: GREY }]);
    });
  }

  if (r.certifications.length) {
    d.heading('Certifications');
    for (const c of r.certifications) d.para([{ text: c.name, font: 'B' }, { text: [c.issuer, c.date].filter(Boolean).map((x) => `  •  ${x}`).join(''), color: GREY }]);
  }
  return d;
}

export function renderPdf(r: TailoredResume): Buffer {
  const { pages } = layout(r);
  // objects: 1 catalog, 2 pages, 3-5 fonts, then per page: page, content, one per link annotation
  const objs: string[] = [];
  const add = (o: string) => objs.push(o);
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add(''); // pages, filled below
  for (const f of ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique']) add(`<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`);
  const kids: number[] = [];
  for (const p of pages) {
    const pageNo = objs.length + 1;
    kids.push(pageNo);
    const content = p.ops.join('\n');
    const annots = p.links.map((_, i) => pageNo + 2 + i);
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${pageNo + 1} 0 R${annots.length ? ` /Annots [${annots.map((a) => `${a} 0 R`).join(' ')}]` : ''} >>`);
    add(`<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`);
    for (const l of p.links) add(`<< /Type /Annot /Subtype /Link /Rect [${l.rect.map((n) => n.toFixed(2)).join(' ')}] /Border [0 0 0] /A << /S /URI /URI ${hex(l.uri)} >> >>`);
  }
  objs[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets = objs.map((o, i) => {
    const at = Buffer.byteLength(pdf, 'latin1');
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return at;
  });
  const xref = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}
