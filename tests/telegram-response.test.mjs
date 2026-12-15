import test from 'node:test';
import assert from 'node:assert/strict';
import { isTelegramApiSuccess } from '../src/lib/telegram-response.ts';

test('accepts only successful Telegram API payloads', () => {
  assert.equal(isTelegramApiSuccess(true, { ok: true, result: { message_id: 1 } }), true);
});

test('rejects HTTP failures even when the body claims success', () => {
  assert.equal(isTelegramApiSuccess(false, { ok: true }), false);
});

test('rejects Telegram API-level errors returned with HTTP success', () => {
  assert.equal(isTelegramApiSuccess(true, { ok: false, error_code: 429 }), false);
});

test('rejects malformed or missing response payloads', () => {
  assert.equal(isTelegramApiSuccess(true, null), false);
  assert.equal(isTelegramApiSuccess(true, 'ok'), false);
  assert.equal(isTelegramApiSuccess(true, {}), false);
});
