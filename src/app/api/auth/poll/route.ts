import { withApiErrorHandling } from '@/lib/api-handler';
import { NextRequest, NextResponse } from 'next/server';
import { pool } from '@/lib/db';
import { hashLoginToken, isWellFormedToken } from '@/lib/login-token';
import { SESSION_COOKIE, SESSION_MAX_AGE, createSessionValue } from '@/lib/session';


// Called by the app while waiting. Once the user confirms in Telegram, this marks the token used and signs them in.
export const GET = withApiErrorHandling(async (req: NextRequest) => {
  const token = req.nextUrl.searchParams.get('token') ?? '';
  if (!isWellFormedToken(token)) {
    return NextResponse.json({ status: 'invalid' }, { status: 400 });
  }

  const { rows } = await pool.query<{ telegramId: string }>(
    `UPDATE "AppLoginToken"
     SET "usedAt" = now()
     WHERE "tokenHash" = $1 AND "expiresAt" > now()
       AND "confirmedAt" IS NOT NULL AND "usedAt" IS NULL
     RETURNING "telegramId"::text AS "telegramId"`,
    [hashLoginToken(token)],
  );

  if (rows[0]) {
    const res = NextResponse.json({ status: 'signed_in' });
    res.cookies.set(SESSION_COOKIE, createSessionValue(rows[0].telegramId), {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_MAX_AGE,
    });
    return res;
  }

  const { rows: pending } = await pool.query(
    `SELECT 1 FROM "AppLoginToken"
     WHERE "tokenHash" = $1 AND "expiresAt" > now() AND "usedAt" IS NULL`,
    [hashLoginToken(token)],
  );
  return NextResponse.json({ status: pending.length ? 'waiting' : 'expired' });
}, 'poll');