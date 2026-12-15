export type ParsedParentRequest = {
  grades: string[];
  subCity: string | null;
  sessions: number | null;
  budget: number | null;
  gender: 'MALE' | 'FEMALE' | null;
  subjects: string | null;
  location: string | null;
  notes: string | null;
};

const SUBJECTS = ['Mathematics', 'Maths', 'English', 'Physics', 'Chemistry', 'Biology', 'Amharic', 'Afaan Oromo', 'History', 'Geography', 'Economics', 'ICT', 'Computer Science', 'Accounting'];

export function parseParentRequestDescription(
  input: string,
  grades: readonly string[],
  subCities: readonly string[],
): ParsedParentRequest {
  const text = input.normalize('NFKC').replace(/\s+/g, ' ').trim();
  const lower = text.toLowerCase();
  const foundGrades = new Set<string>();
  if (/\b(kindergarten|kg)\b/i.test(text)) foundGrades.add('KG');
  const gradeMatches = [...text.matchAll(/\b(?:grade\s*(\d{1,2})|(\d{1,2})(?:st|nd|rd|th)?\s*grade)\b/gi)];
  for (const match of gradeMatches) {
    const value = Number(match[1] || match[2]);
    const grade = 'Grade ' + value;
    if (grades.includes(grade)) foundGrades.add(grade);
  }

  const normalizedText = lower.replace(/[-\s]+/g, ' ');
  const subCity = subCities.find((city) => normalizedText.includes(city.toLowerCase().replace(/[-\s]+/g, ' '))) ?? null;

  let sessions: number | null = null;
  const sessionMatch = text.match(/\b([2-5])\s*(?:sessions?|times?)\s*(?:per|a|each|\/)\s*week\b|\b([2-5])\s*x\s*(?:weekly|per week)\b/i);
  if (sessionMatch) sessions = Number(sessionMatch[1] || sessionMatch[2]);
  else {
    const wordSession = text.match(/\b(two|three|four|five)\s+(?:sessions?|times?)\s+(?:per|a|each|\/)\s+week\b/i);
    const values: Record<string, number> = { two: 2, three: 3, four: 4, five: 5 };
    if (wordSession) sessions = values[wordSession[1].toLowerCase()];
    else if (/\btwice\s+(?:a|per)\s+week\b/i.test(text)) sessions = 2;
    else if (/\bthree times\s+(?:a|per)\s+week\b/i.test(text)) sessions = 3;
    else if (/\bfour times\s+(?:a|per)\s+week\b/i.test(text)) sessions = 4;
    else if (/\bfive times\s+(?:a|per)\s+week\b/i.test(text)) sessions = 5;
  }

  const money = text.match(/(?:budget(?:\s+of)?|around|about|maximum|max)?\s*(\d{1,2}(?:,\d{3})+|\d{3,5})\s*(?:ETB|birr|ብር)\b/i);
  const budgetValue = money ? Number(money[1].replace(/,/g, '')) : NaN;
  const budget = Number.isInteger(budgetValue) && budgetValue >= 500 && budgetValue <= 20000 ? budgetValue : null;

  const gender = /\b(?:female|woman|girl)\s+(?:tutor|teacher)\b|\b(?:tutor|teacher)\s+(?:must be\s+)?female\b/i.test(text)
    ? 'FEMALE'
    : /\b(?:male|man|boy)\s+(?:tutor|teacher)\b|\b(?:tutor|teacher)\s+(?:must be\s+)?male\b/i.test(text)
      ? 'MALE' : null;

  const subjects = SUBJECTS.filter((subject) => new RegExp('\\b' + subject + '\\b', 'i').test(text));
  const near = text.match(/\b(?:near|around|close to)\s+([^,.!?;]{2,50})/i);
  const location = near?.[1]?.trim() ?? null;
  const notes = text
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b/g, '')
    .replace(/@[A-Za-z0-9_]{3,}/g, '')
    .replace(/\+?\d[\d\s-]{7,}\d/g, '[contact details removed]')
    .slice(0, 500).trim() || null;

  return { grades: [...foundGrades], subCity, sessions, budget, gender, subjects: subjects.length ? [...new Set(subjects)].join(', ') : null, location, notes };
}
