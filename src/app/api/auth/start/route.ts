import { NextResponse } from 'next/server';
import { pool } from '@/lib/db';
import { LOGIN_TOKEN_MINUTES, hashLoginToken, newLoginToken } from '@/lib/login-token';


// Starts a sign-in: stores a hashed one-time token and returns the Telegram link to open.
export async function POST() {
  const token = newLoginToken();
  await pool.query(
    `INSERT INTO "AppLoginToken" ("tokenHash", "expiresAt")
     VALUES ($1, now() + make_interval(mins => $2::int))`,
    [hashLoginToken(token), LOGIN_TOKEN_MINUTES],
  );
  // Accept "@name" or "name", with stray spaces. Telegram links need the bare username.
  const bot = (process.env.BOT_USERNAME ?? 'NextTutorBot').trim().replace(/^@/, '');
  return NextResponse.json({
    token,
    telegramUrl: `https://t.me/${bot}?start=login_${token}`,
    expiresInMinutes: LOGIN_TOKEN_MINUTES,
  });
}
