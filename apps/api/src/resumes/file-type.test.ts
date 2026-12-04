import assert from 'node:assert/strict';
import { it } from 'node:test';
import { detectResumeType } from './file-type';

it('detects pdf and docx by magic bytes, rejects others', () => {
  assert.equal(detectResumeType(Buffer.from('%PDF-1.7\n...')), 'pdf');
  const docx = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('....word/document.xml....')]);
  assert.equal(detectResumeType(docx), 'docx');
  const otherZip = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('xl/workbook.xml')]);
  assert.equal(detectResumeType(otherZip), null);
  assert.equal(detectResumeType(Buffer.from('hello.pdf')), null);
});
