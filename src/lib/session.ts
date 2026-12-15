import 'server-only';
import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { connection } from 'next/server';

// Signed, httpOnly session cookie. The payload carries only the Telegram ID and an expiry time.
export const SESSION_COOKIE = 'bt_session';
const SESSION_DAYS = 30;

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SESSION_SECRET must be set to at least 32 characters.');
  return s;
}

function sign(payload: string): string {
  return createHmac('sha256', secret()).update(payload).digest('base64url');
}

export function createSessionValue(telegramId: string): string {
  const payload = Buffer.from(JSON.stringify({ tg: telegramId, exp: Date.now() + SESSION_DAYS * 864e5, n: randomBytes(8).toString('hex') })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function readSessionValue(value: string | undefined): { telegramId: string } | null {
  if (!value) return null;
  const [payload, sig] = value.split('.');
  if (!payload || !sig) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { tg: string; exp: number };
    if (typeof data.exp !== 'number' || data.exp < Date.now()) return null;
    return { telegramId: String(data.tg) };
  } catch {
    return null;
  }
}

export async function getSession(): Promise<{ telegramId: string } | null> {
  // The session check depends on the clock and the cookie, so it is always evaluated per request.
  await connection();
  const store = await cookies();
  return readSessionValue(store.get(SESSION_COOKIE)?.value);
}

export const SESSION_MAX_AGE = SESSION_DAYS * 24 * 60 * 60;
