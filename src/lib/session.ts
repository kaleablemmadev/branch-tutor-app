import 'server-only';
import { cookies, headers } from 'next/headers';
import { connection } from 'next/server';
import { createSessionValue, readSessionValue } from '@/lib/session-token';

export { createSessionValue, readSessionValue } from '@/lib/session-token';

// Signed, httpOnly session cookie. The payload carries only the Telegram ID and an expiry time.
export const SESSION_COOKIE = 'bt_session';
const SESSION_DAYS = 30;

export async function getSession(): Promise<{ telegramId: string } | null> {
  // The session check depends on the clock and the cookie, so it is always evaluated per request.
  await connection();
  const store = await cookies();
  const cookieSession = readSessionValue(store.get(SESSION_COOKIE)?.value);
  if (cookieSession) return cookieSession;

  // Native clients keep this signed token in the platform's secure storage and send it as a bearer credential.
  const authorization = (await headers()).get('authorization');
  const match = authorization?.match(/^Bearer\\s+(.+)$/i);
  return readSessionValue(match?.[1]);
}

export const SESSION_MAX_AGE = SESSION_DAYS * 24 * 60 * 60;
