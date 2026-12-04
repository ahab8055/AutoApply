import type { TailoredResume } from '@autoapply/shared';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';

const h = (text: string) => new Paragraph({ text, heading: HeadingLevel.HEADING_2, spacing: { before: 240, after: 80 } });
const line = (bold: string, rest = '') => new Paragraph({ children: [new TextRun({ text: bold, bold: true }), new TextRun(rest)] });
const bullet = (text: string) => new Paragraph({ text, bullet: { level: 0 } });
const dates = (a: string, b: string) => [a, b].filter(Boolean).join(' – ');

/** Plain single-column layout: ATS parsers read it reliably. */
export function renderDocx(r: TailoredResume): Promise<Buffer> {
  const body: Paragraph[] = [
    new Paragraph({ text: r.name, heading: HeadingLevel.TITLE }),
    new Paragraph({ children: [new TextRun({ text: r.title, bold: true })] }),
    new Paragraph(r.contact.join(' · ')),
  ];
  if (r.summary) body.push(h('Summary'), new Paragraph(r.summary));
  if (r.skills.length) body.push(h('Skills'), new Paragraph(r.skills.join(', ')));
  if (r.experience.length) {
    body.push(h('Experience'));
    for (const e of r.experience) {
      body.push(line(`${e.title} — ${e.company}`, `  ${[e.location, dates(e.startDate, e.endDate)].filter(Boolean).join(' · ')}`));
      body.push(...e.highlights.map(bullet));
    }
  }
  if (r.projects.length) {
    body.push(h('Projects'));
    for (const p of r.projects) body.push(line(p.name, p.description ? ` — ${p.description}` : ''));
  }
  if (r.education.length) {
    body.push(h('Education'));
    for (const e of r.education) body.push(line([e.degree, e.field].filter(Boolean).join(', ') || e.institution, `  ${e.degree || e.field ? e.institution + ' · ' : ''}${dates(e.startDate, e.endDate)}`));
  }
  if (r.certifications.length) {
    body.push(h('Certifications'));
    for (const c of r.certifications) body.push(line(c.name, [c.issuer, c.date].filter(Boolean).map((x) => ` · ${x}`).join('')));
  }
  return Packer.toBuffer(new Document({ sections: [{ children: body }] }));
}
