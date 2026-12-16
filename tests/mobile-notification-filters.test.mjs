import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTutorNotificationFilters } from '../src/lib/mobile-notification-filters.ts';

test('uses safe defaults when no notification filters are supplied', () => {
  const result = parseTutorNotificationFilters(new URLSearchParams());
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.filters, {
    status: 'ALL', query: '', minPay: 0, maxPay: 0, type: 'ALL', sinceDays: 0,
  });
});

test('accepts supported status, type, date and pay filters', () => {
  const result = parseTutorNotificationFilters(new URLSearchParams(
    'status=QUEUED&type=OFFER&since=30&minPay=1500&maxPay=5000&q=math',
  ));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.filters.status, 'QUEUED');
  assert.equal(result.filters.type, 'OFFER');
  assert.equal(result.filters.sinceDays, 30);
  assert.equal(result.filters.minPay, 1500);
  assert.equal(result.filters.maxPay, 5000);
  assert.equal(result.filters.query, 'math');
});

test('rejects unsupported status, type and date filters', () => {
  assert.deepEqual(parseTutorNotificationFilters(new URLSearchParams('status=ADMIN')), {
    ok: false, error: 'invalid_status',
  });
  assert.deepEqual(parseTutorNotificationFilters(new URLSearchParams('type=PRIVATE')), {
    ok: false, error: 'invalid_type',
  });
  assert.deepEqual(parseTutorNotificationFilters(new URLSearchParams('since=365')), {
    ok: false, error: 'invalid_since',
  });
});

test('rejects malformed, negative, fractional and excessive pay values', () => {
  for (const value of ['abc', '-10', '10.5', '1000001']) {
    const result = parseTutorNotificationFilters(new URLSearchParams('minPay=' + encodeURIComponent(value)));
    assert.equal(result.ok, false, value);
    if (!result.ok) assert.equal(result.error, 'invalid_pay');
  }
});

test('rejects reversed pay ranges', () => {
  assert.deepEqual(parseTutorNotificationFilters(new URLSearchParams('minPay=5000&maxPay=1000')), {
    ok: false, error: 'invalid_pay_range',
  });
});

test('bounds free-text searches to 80 characters', () => {
  const result = parseTutorNotificationFilters(new URLSearchParams('q=' + 'x'.repeat(120)));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.filters.query.length, 80);
});
