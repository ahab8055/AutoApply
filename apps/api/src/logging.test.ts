import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import { test } from 'node:test';
import pino from 'pino';
import { REDACT } from './logging';

test('log redaction: cookies, auth headers, passwords, tokens and file payloads never reach the log', () => {
  let out = '';
  const log = pino({ redact: REDACT }, new Writable({ write: (c, _e, cb) => ((out += c), cb()) }));
  log.info({ req: { method: 'POST', url: '/api/auth/login', headers: { cookie: 'aa_session=SECRET-COOKIE', authorization: 'Bearer SECRET-BEARER' }, body: { password: 'SECRET-PW' } } });
  log.info({ res: { statusCode: 200, headers: { 'set-cookie': 'aa_session=SECRET-SET-COOKIE' } } });
  log.info({ password: 'SECRET-PW2', user: { passwordHash: 'SECRET-HASH', token: 'SECRET-TOKEN' } });
  log.info({ payload: { resume: { base64: 'SECRET-FILE' } } });
  assert.doesNotMatch(out, /SECRET/);
  assert.match(out, /\/api\/auth\/login/); // still useful
});
