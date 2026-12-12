// Mirrors the bot's rules (bot/src/subjects.ts and bot/src/salary.ts).
export const MAX_SUBJECTS = 12;
export const MAX_SUBJECT_LENGTH = 60;
export const SALARY_VALUES = [2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000];

export function parseSubjects(input: string): { values: string[]; error?: string } {
  const parts = input
    .split(/[,;\n]/)
    .map((v) => v.trim().replace(/\s+/g, ' '))
    .filter(Boolean);
  const unique = new Map<string, string>();
  for (const v of parts) {
    const key = v.toLocaleLowerCase();
    if (!unique.has(key)) unique.set(key, v);
  }
  const values = [...unique.values()];
  if (values.length > MAX_SUBJECTS) return { values: [], error: 'subjects' };
  if (values.some((v) => v.length > MAX_SUBJECT_LENGTH)) return { values: [], error: 'subjects' };
  return { values };
}
