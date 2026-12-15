'use client';

import { useState } from 'react';
import { Sparkles, WandSparkles } from 'lucide-react';

type Parsed = {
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

function parseDescription(input: string, grades: readonly string[], subCities: readonly string[]): Parsed {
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

  const subCity = subCities.find((city) => {
    const normalized = city.toLowerCase().replace(/[-\s]+/g, ' ');
    return lower.replace(/[-\s]+/g, ' ').includes(normalized);
  }) ?? null;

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

function applyToForm(parsed: Parsed) {
  const form = document.querySelector<HTMLFormElement>('[data-parent-request-form]');
  if (!form) return;
  const setValue = (name: string, value: string) => {
    const field = form.elements.namedItem(name);
    if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }
  };
  if (parsed.grades.length) {
    form.querySelectorAll<HTMLInputElement>('input[name="grades"]').forEach((field) => { field.checked = parsed.grades.includes(field.value); });
  }
  if (parsed.subCity) form.querySelectorAll<HTMLInputElement>('input[name="subCity"]').forEach((field) => { field.checked = field.value === parsed.subCity; });
  if (parsed.sessions) form.querySelectorAll<HTMLInputElement>('input[name="sessionsPerWeek"]').forEach((field) => { field.checked = Number(field.value) === parsed.sessions; });
  if (parsed.gender) form.querySelectorAll<HTMLInputElement>('input[name="preferredTutorGender"]').forEach((field) => { field.checked = field.value === parsed.gender; });
  if (parsed.budget) setValue('budgetEtb', String(parsed.budget));
  if (parsed.subjects) setValue('weakSubjects', parsed.subjects);
  if (parsed.location) setValue('locationDetail', parsed.location);
  if (parsed.notes) setValue('notes', parsed.notes);
}

export default function ParentDescriptionAssistant({ grades, subCities }: { grades: readonly string[]; subCities: readonly string[] }) {
  const [description, setDescription] = useState('');
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [message, setMessage] = useState('');
  const [applied, setApplied] = useState(false);

  function analyze() {
    if (description.trim().length < 12) {
      setMessage('Add a little more detail so I can identify the request fields.');
      setParsed(null);
      return;
    }
    const result = parseDescription(description, grades, subCities);
    if (!result.grades.length && !result.subCity && !result.sessions && !result.budget && !result.gender && !result.subjects && !result.location) {
      setMessage('I could not identify any supported fields. You can still complete the form manually.');
      setParsed(null);
      return;
    }
    setParsed(result);
    setApplied(false);
    setMessage('Review the details below, then apply them to the form.');
  }

  function apply() {
    if (!parsed) return;
    applyToForm(parsed);
    setApplied(true);
    setMessage('Details added. Review every field before submitting your request.');
  }

  const summary = parsed ? [
    parsed.grades.length ? parsed.grades.join(', ') : null,
    parsed.subCity,
    parsed.sessions ? parsed.sessions + ' sessions/week' : null,
    parsed.budget ? parsed.budget.toLocaleString() + ' ETB/month' : null,
    parsed.gender ? parsed.gender.toLowerCase() + ' tutor' : null,
    parsed.subjects,
    parsed.location ? 'Near ' + parsed.location : null,
  ].filter(Boolean) : [];

  return (
    <section className="space-y-3 rounded-2xl border border-primary/20 bg-primary/[0.03] p-4">
      <div className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-primary" /><h2 className="text-sm font-semibold">Describe what you need</h2></div>
      <p className="text-xs text-muted-foreground">Write naturally. This helper runs on your device; it does not send your description to an AI service. It only fills fields it can recognize.</p>
      <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={3} maxLength={1500} placeholder="Example: I need a female tutor for Grade 8 and Grade 10 in Bole, three sessions per week, around 3,000 birr per child. Help with Mathematics and English." className="w-full rounded-xl border border-input bg-background p-3 text-sm" />
      <button type="button" onClick={analyze} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"><WandSparkles className="h-4 w-4" /> Find request details</button>
      {summary.length ? <div className="space-y-2 rounded-xl border bg-background p-3"><p className="text-xs font-medium">Details found</p><ul className="flex flex-wrap gap-2">{summary.map((item) => <li key={item} className="rounded-full bg-muted px-2.5 py-1 text-xs">{item}</li>)}</ul><button type="button" onClick={apply} className="rounded-lg border px-3 py-2 text-xs font-medium hover:bg-muted">{applied ? 'Apply again' : 'Apply details to form'}</button></div> : null}
      {message ? <p role="status" className="text-xs text-muted-foreground">{message}</p> : null}
    </section>
  );
}
