export const DEFAULT_OFFER_TEMPLATE = `📢 NEW TUTORING OPPORTUNITY!

🎓 Grades: {GRADES}
📍 Area: {SUB_CITY}
📌 Location: {LOCATION}

📅 Sessions: {SESSIONS_PER_WEEK} days/week
⏰ Hours per session: {HOURS_PER_SESSION}

💵 Monthly salary: {MONTHLY_SALARY}
💰 Hourly salary: {HOURLY_SALARY}
👩‍🏫 Tutor gender: {GENDER}

📝 Requirements: {REQUIREMENTS}

📩 Contact: {CONTACT}

Share this opportunity!`;

export const OFFER_TEMPLATE_PLACEHOLDERS = [
  'SUBJECT', 'GRADES', 'SUB_CITY', 'LOCATION', 'SESSIONS_PER_WEEK',
  'HOURS_PER_SESSION', 'MONTHLY_SALARY', 'HOURLY_SALARY', 'SALARY',
  'GENDER', 'REQUIREMENTS', 'CONTACT', 'AGENCY_NAME', 'TITLE', 'STATUS',
] as const;

export function validateOfferTemplate(template: string): string[] {
  const used = [...template.matchAll(/\{([^{}]+)\}/g)]
    .map((match) => match[1].trim().toUpperCase().replace(/\s+/g, '_'));
  const supported = new Set<string>(OFFER_TEMPLATE_PLACEHOLDERS);
  return [...new Set(used.filter((name) => !supported.has(name)))];
}
