import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';

const validTime = (value: unknown) => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
export const GET = withApiErrorHandling(async () => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const { rows: subscriber } = await pool.query<{ id: string }>(
    'SELECT id FROM "TelegramSubscriber" WHERE "telegramId" = $1 AND "subCity" IS NOT NULL LIMIT 1',
    [Number(session.telegramId)],
  );
  if (!subscriber[0]) return NextResponse.json({ error: 'not_registered' }, { status: 403 });
  const { rows } = await pool.query<{ dayOfWeek: number; startTime: string; endTime: string }>(
    `SELECT "dayOfWeek", to_char("startTime", 'HH24:MI') AS "startTime", to_char("endTime", 'HH24:MI') AS "endTime"
     FROM "TutorAvailability" WHERE "subscriberId" = $1 ORDER BY "dayOfWeek"`,
    [subscriber[0].id],
  );
  return NextResponse.json({ days: rows }, { headers: { 'Cache-Control': 'no-store' } });
}, 'mobile-availability');

export const PUT = withApiErrorHandling(async (request: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const body = await request.json().catch(() => null) as { days?: unknown } | null;
  if (!body || !Array.isArray(body.days) || body.days.length > 7) return NextResponse.json({ error: 'days' }, { status: 400 });
  const seen = new Set<number>();
  const days: { day: number; start: string; end: string }[] = [];
  for (const item of body.days) {
    if (!item || typeof item !== 'object') return NextResponse.json({ error: 'days' }, { status: 400 });
    const row = item as { dayOfWeek?: unknown; startTime?: unknown; endTime?: unknown };
    const day = Number(row.dayOfWeek);
    if (!Number.isInteger(day) || day < 0 || day > 6 || seen.has(day) ||
      !validTime(row.startTime) || !validTime(row.endTime) || String(row.startTime) >= String(row.endTime)) {
      return NextResponse.json({ error: 'time' }, { status: 400 });
    }
    seen.add(day);
    days.push({ day, start: String(row.startTime), end: String(row.endTime) });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ id: string }>(
      'SELECT id FROM "TelegramSubscriber" WHERE "telegramId" = $1 AND "subCity" IS NOT NULL FOR UPDATE',
      [Number(session.telegramId)],
    );
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'not_registered' }, { status: 403 });
    }
    await client.query('DELETE FROM "TutorAvailability" WHERE "subscriberId" = $1', [rows[0].id]);
    for (const day of days) await client.query(
      'INSERT INTO "TutorAvailability" ("subscriberId", "dayOfWeek", "startTime", "endTime") VALUES ($1, $2, $3::time, $4::time)',
      [rows[0].id, day.day, day.start, day.end],
    );
    await client.query('COMMIT');
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally { client.release(); }
}, 'mobile-availability-save');
