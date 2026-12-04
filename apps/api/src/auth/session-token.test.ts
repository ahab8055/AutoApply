import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hashToken, isExpired, newSessionToken } from './session-token';

describe('session token', () => {
  it('generates unique 256-bit tokens', () => {
    const a = newSessionToken();
    assert.notEqual(a, newSessionToken());
    assert.equal(Buffer.from(a, 'base64url').length, 32);
  });

  it('hash is deterministic and never equals the token', () => {
    const t = newSessionToken();
    assert.equal(hashToken(t), hashToken(t));
    assert.notEqual(hashToken(t), t);
    assert.match(hashToken(t), /^[0-9a-f]{64}$/);
  });

  it('treats expiry instant as expired', () => {
    const now = new Date('2026-01-01T00:00:00Z');
    assert.equal(isExpired(now, now), true);
    assert.equal(isExpired(new Date(now.getTime() + 1), now), false);
  });
});
