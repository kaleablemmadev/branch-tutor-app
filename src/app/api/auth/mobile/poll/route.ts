import { withApiErrorHandling } from '@/lib/api-handler';
import { NextRequest, NextResponse } from 'next/server';
import { pool } from '@/lib/db';
import { hashLoginToken, isWellFormedToken } from '@/lib/login-token';
import { createSessionValue } from '@/lib/session';

// Native sign-in exchanges a confirmed, one-time Telegram login token for a signed session credential.
// The app stores this credential in Android Keystore / iOS Keychain via Expo SecureStore.
export const GET = withApiErrorHandling(async (req: NextRequest) => {
  const token = req.nextUrl.searchParams.get('token') ?? '';
  if (!isWellFormedToken(token)) {
    return NextResponse.json({ status: 'invalid' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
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
    return NextResponse.json({
      status: 'signed_in',
      sessionToken: createSessionValue(rows[0].telegramId),
    }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const { rows: pending } = await pool.query(
    `SELECT 1 FROM "AppLoginToken"
     WHERE "tokenHash" = $1 AND "expiresAt" > now() AND "usedAt" IS NULL`,
    [hashLoginToken(token)],
  );
  return NextResponse.json({ status: pending.length ? 'waiting' : 'expired' }, {
    headers: { 'Cache-Control': 'no-store' },
  });
}, 'poll');