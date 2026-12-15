// Small helpers shared by the new app features.

export function referralCode(telegramId: number): string {
  return `T${telegramId.toString(36).toUpperCase()}`;
}

// Quiet hours are whole hours in Africa/Nairobi time. A window can cross midnight (e.g. 22 to 7).
export function isQuietNow(from: number | null, to: number | null, now: Date = new Date()): boolean {
  if (from == null || to == null || from === to) return false;
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Africa/Nairobi' }).format(now)) % 24;
  return from < to ? hour >= from && hour < to : hour >= from || hour < to;
}
