import test from 'node:test';
import assert from 'node:assert/strict';
import nextConfig from '../next.config.ts';

test('mobile API responses are protected from intermediary and browser caching', async () => {
  const rules = await nextConfig.headers?.();
  assert.ok(Array.isArray(rules));

  const mobileRule = rules.find((rule) => rule.source === '/api/mobile/:path*');
  assert.ok(mobileRule, 'mobile API header rule should exist');

  const headers = new Map(mobileRule.headers.map((header) => [header.key.toLowerCase(), header.value]));
  assert.equal(headers.get('cache-control'), 'no-store, max-age=0');
  assert.equal(headers.get('pragma'), 'no-cache');
  assert.equal(headers.get('expires'), '0');
});
