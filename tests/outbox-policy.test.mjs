import test from 'node:test';
import assert from 'node:assert/strict';
import { retryDelaySeconds, classifyTelegramError, OUTBOX_MAX_ATTEMPTS, OUTBOX_LEASE_SECONDS } from '../src/lib/outbox-policy.ts';

// Golden values. The bot keeps an identical copy in shared/rules/outbox-policy.ts; these must match it.
test('outbox policy constants', () => {
  assert.equal(OUTBOX_MAX_ATTEMPTS, 8);
  assert.equal(OUTBOX_LEASE_SECONDS, 120);
});

test('retry delay backs off and honours Telegram retry_after', () => {
  assert.equal(retryDelaySeconds(1), 5);
  assert.equal(retryDelaySeconds(2), 10);
  assert.ok(retryDelaySeconds(20) <= 3600);
  assert.equal(retryDelaySeconds(1, 42), 42);
});

test('Telegram errors are classified', () => {
  assert.equal(classifyTelegramError(429), 'RETRY');
  assert.equal(classifyTelegramError(500), 'RETRY');
  assert.equal(classifyTelegramError(404), 'RETRY');
  assert.equal(classifyTelegramError(403), 'PERMANENT');
  assert.equal(classifyTelegramError(400), 'PERMANENT');
});
