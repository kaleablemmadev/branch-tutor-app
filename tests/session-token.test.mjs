import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createSessionValue, readSessionValue } from '../src/lib/session-token.ts';

process.env.SESSION_SECRET = 'test-session-secret-with-at-least-32-characters';

function signedPayload(payload) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', process.env.SESSION_SECRET).update(encoded).digest('base64url');
  return encoded + '.' + signature;
}

test('round-trips a valid Telegram session', () => {
  const token = createSessionValue('123456789');
  assert.deepEqual(readSessionValue(token), { telegramId: '123456789' });
});

test('rejects missing, oversized, malformed and extra-segment tokens', () => {
  assert.equal(readSessionValue(undefined), null);
  assert.equal(readSessionValue(''), null);
  assert.equal(readSessionValue('x'.repeat(2049)), null);
  assert.equal(readSessionValue('a.b.c'), null);
  assert.equal(readSessionValue('not-a-token'), null);
});

test('rejects tampered signatures and malformed signed payloads', () => {
  const token = createSessionValue('123456789');
  const [payload, signature] = token.split('.');
  assert.equal(readSessionValue(payload + '.' + (signature[0] === 'A' ? 'B' : 'A') + signature.slice(1)), null);
  assert.equal(readSessionValue(signedPayload({ tg: '', exp: Date.now() + 10000, n: '0123456789abcdef' })), null);
  assert.equal(readSessionValue(signedPayload({ tg: '123456789', exp: Date.now() + 10000 })), null);
});

test('rejects expired and unsafe Telegram identities', () => {
  assert.equal(readSessionValue(signedPayload({ tg: '123456789', exp: Date.now() - 1, n: '0123456789abcdef' })), null);
  assert.equal(readSessionValue(signedPayload({ tg: '9007199254740992', exp: Date.now() + 10000, n: '0123456789abcdef' })), null);
  assert.throws(() => createSessionValue('0'));
  assert.throws(() => createSessionValue('not-a-number'));
});
