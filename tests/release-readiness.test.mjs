import test from 'node:test';
import assert from 'node:assert/strict';
import { parseParentRequestDescription } from '../src/lib/parent-request-parser.ts';
import { safeInternalPath } from '../src/lib/safe-redirect.ts';

const grades = ['KG', ...Array.from({ length: 12 }, (_, index) => 'Grade ' + (index + 1))];
const subCities = ['Bole', 'Arada', 'Yeka', 'Nifas Silk-Lafto'];

test('extracts supported parent request fields without guessing', () => {
  const parsed = parseParentRequestDescription(
    'I need a female tutor for Grade 8 and Grade 10 in Bole, three sessions per week, around 3,000 birr per child. Help with Mathematics and English.',
    grades,
    subCities,
  );
  assert.deepEqual(parsed.grades, ['Grade 8', 'Grade 10']);
  assert.equal(parsed.subCity, 'Bole');
  assert.equal(parsed.sessions, 3);
  assert.equal(parsed.budget, 3000);
  assert.equal(parsed.gender, 'FEMALE');
  assert.equal(parsed.subjects, 'Mathematics, English');
});

test('does not accept unsupported grades or out-of-range budgets', () => {
  const parsed = parseParentRequestDescription('Grade 13 tutor in Bole for 25,000 birr', grades, subCities);
  assert.deepEqual(parsed.grades, []);
  assert.equal(parsed.budget, null);
});

test('removes contact details from the notes copied into the parent form', () => {
  const parsed = parseParentRequestDescription('Grade 7 in Bole. Contact 0911234567 or @parent_name', grades, subCities);
  assert.equal(parsed.notes?.includes('0911234567'), false);
  assert.equal(parsed.notes?.includes('@parent_name'), false);
});

test('allows only safe same-origin return paths', () => {
  assert.equal(safeInternalPath('/parent/notifications?unread=1'), '/parent/notifications?unread=1');
  assert.equal(safeInternalPath('//evil.example'), '/tutor');
  assert.equal(safeInternalPath('https://evil.example'), '/tutor');
  assert.equal(safeInternalPath('/\\\\evil.example/path'), '/tutor');
  assert.equal(safeInternalPath(null), '/tutor');
});
