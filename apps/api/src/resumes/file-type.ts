import mammoth from 'mammoth';
import { extractText } from 'unpdf';

export type ResumeFileType = 'pdf' | 'docx';
export const MIME: Record<ResumeFileType, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

/** Trust file bytes, not the client's filename or Content-Type. */
export function detectResumeType(buf: Buffer): ResumeFileType | null {
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  // DOCX = zip whose (uncompressed) central directory lists word/document.xml
  if (buf.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])) && buf.includes('word/document.xml')) return 'docx';
  return null;
}

export async function extractResumeText(buf: Buffer, type: ResumeFileType): Promise<string> {
  const text =
    type === 'pdf'
      ? (await extractText(new Uint8Array(buf), { mergePages: true })).text
      : (await mammoth.extractRawText({ buffer: buf })).value;
  return text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
