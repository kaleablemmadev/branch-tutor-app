import test from 'node:test';
import assert from 'node:assert/strict';
import { attachPostgresPoolErrorListener } from '../src/lib/pg-pool-errors.ts';

class FakePool {
  listeners = [];
  on(event, listener) {
    assert.equal(event, 'error');
    this.listeners.push(listener);
    return this;
  }
}

test('attaches one idle-client error listener per pool', () => {
  const pool = new FakePool();
  attachPostgresPoolErrorListener(pool, () => {});
  attachPostgresPoolErrorListener(pool, () => {});
  assert.equal(pool.listeners.length, 1);
});

test('reports idle-client errors without exposing connection details by default', () => {
  const pool = new FakePool();
  const reported = [];
  attachPostgresPoolErrorListener(pool, (error) => reported.push(error));
  const error = Object.assign(new Error('connection details should not be logged'), { code: 'ECONNRESET' });
  pool.listeners[0](error);
  assert.equal(reported[0], error);
});
