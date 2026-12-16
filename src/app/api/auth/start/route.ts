import { withApiErrorHandling } from '@/lib/api-handler';
import { createHmac } from 'node:crypto';
import { NextResponse } from 'next/server';
import { pool } from '@/lib/db';
import { LOGIN_TOKEN_MINUTES, hashLoginToken, newLoginToken } from '@/lib/login-token';

const RATE_LIMIT = 8;
const WINDOW_MINUTES = 15;

function getClientAddressHash(request: Request): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error('SESSION_SECRET must be configured.');
  const realIp = request.headers.get('x-real-ip')?.trim();
  const forwarded = request.headers.get('x-forwarded-for')?.split(',').map((value) => value.trim()).filter(Boolean);
  const address = realIp || forwarded?.[forwarded.length - 1] || 'unknown';
  return createHmac('sha256', secret).update(address).digest('hex');
}

// Limits token creation without storing the visitor's raw IP address.
export const POST = withApiErrorHandling(async (request: Request) => {
  const ipHash = getClientAddressHash(request);
  const { rows } = await pool.query<{ attempts: number; windowStartedAt: Date }>(
    `INSERT INTO "AppLoginRateLimit" ("ipHash", attempts, "windowStartedAt", "updatedAt")
     VALUES ($1, 1, now(), now())
     ON CONFLICT ("ipHash") DO UPDATE SET
       attempts = CASE
         WHEN "AppLoginRateLimit"."windowStartedAt" <= now() - make_interval(mins => $2::int) THEN 1
         ELSE "AppLoginRateLimit".attempts + 1
       END,
       "windowStartedAt" = CASE
         WHEN "AppLoginRateLimit"."windowStartedAt" <= now() - make_interval(mins => $2::int) THEN now()
         ELSE "AppLoginRateLimit"."windowStartedAt"
       END,
       "updatedAt" = now()
     RETURNING attempts, "windowStartedAt"`,
    [ipHash, WINDOW_MINUTES],
  );
  if (Number(rows[0]?.attempts ?? 0) > RATE_LIMIT) {
    const retryAfter = Math.max(1, Math.ceil((new Date(rows[0].windowStartedAt).getTime() + WINDOW_MINUTES * 60_000 - Date.now()) / 1000));
    return NextResponse.json(
      { error: 'rate_limited', message: 'Too many sign-in links were requested. Please wait before trying again.' },
      { status: 429, headers: { 'Retry-After': String(retryAfter), 'Cache-Control': 'no-store' } },
    );
  }

  const token = newLoginToken();
  await pool.query(
    `INSERT INTO "AppLoginToken" ("tokenHash", "expiresAt")
     VALUES ($1, now() + make_interval(mins => $2::int))`,
    [hashLoginToken(token), LOGIN_TOKEN_MINUTES],
  );
  const bot = (process.env.BOT_USERNAME ?? 'NextTutorBot').trim().replace(/^@/, '');
  return NextResponse.json({
    token,
    telegramUrl: `https://t.me/${bot}?start=login_${token}`,
    expiresInMinutes: LOGIN_TOKEN_MINUTES,
  }, { headers: { 'Cache-Control': 'no-store' } });
}, 'start');