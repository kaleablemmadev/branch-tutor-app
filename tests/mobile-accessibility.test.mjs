import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('native Pressable controls declare an explicit accessibility role', async () => {
  const source = await readFile(new URL('../mobile/App.tsx', import.meta.url), 'utf8');
  const controls = [...source.matchAll(/<Pressable\\b[^>]*>/gs)].map(([tag]) => tag);

  assert.ok(controls.length > 50, 'expected to inspect the native app controls');
  for (const [index, tag] of controls.entries()) {
    assert.match(tag, /\\baccessibilityRole\\s*=/, `Pressable #${index + 1} is missing an accessibility role`);
    assert.equal((tag.match(/\\baccessibilityRole\\s*=/g) ?? []).length, 1,
      `Pressable #${index + 1} declares more than one accessibility role`);
  }
});
