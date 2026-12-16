import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('native Pressable controls declare an explicit accessibility role', async () => {
  const source = await readFile(new URL('../mobile/App.tsx', import.meta.url), 'utf8');
  const controlCount = [...source.matchAll(/<Pressable\\b/g)].length;
  const accessibleControlCount = [...source.matchAll(/<Pressable\\b[^<]*?\\baccessibilityRole\\s*=/gs)].length;

  assert.ok(controlCount > 50, 'expected to inspect the native app controls');
  assert.equal(accessibleControlCount, controlCount, 'every Pressable must declare exactly one accessibility role');
  assert.match(source, /accessibilityRole="checkbox"/, 'availability toggles should retain checkbox semantics');
});
