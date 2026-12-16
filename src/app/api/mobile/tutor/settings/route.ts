import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';

export const GET = withApiErrorHandling(async () => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const { rows } = await pool.query(
    `SELECT s.id, s.status, s."pausedUntil", s."quietFromHour", s."quietToHour",
       COALESCE((SELECT p.enabled FROM "NotificationPreference" p WHERE p."subscriberId" = s.id AND p.category = 'OFFER_ALERTS'), true) AS "offerAlerts",
       COALESCE((SELECT p.enabled FROM "NotificationPreference" p WHERE p."subscriberId" = s.id AND p.category = 'OFFER_LIST'), false) AS "offerList"
     FROM "TelegramSubscriber" s WHERE s."telegramId" = $1 AND s."subCity" IS NOT NULL LIMIT 1`,
    [Number(session.telegramId)],
  );
  if (!rows[0]) return NextResponse.json({ error: 'not_registered' }, { status: 403 });
  const { id: _id, ...settings } = rows[0];
  return NextResponse.json({ settings }, { headers: { 'Cache-Control': 'no-store' } });
}, 'mobile-tutor-settings');

export const PATCH = withApiErrorHandling(async (request: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const body = await request.json().catch(() => null) as {
    offerAlerts?: unknown; offerList?: unknown; quietFromHour?: unknown; quietToHour?: unknown; statusAction?: unknown;
  } | null;
  if (!body) return NextResponse.json({ error: 'invalid' }, { status: 400 });
  const hasAlerts = Object.prototype.hasOwnProperty.call(body, 'offerAlerts');
  const hasList = Object.prototype.hasOwnProperty.call(body, 'offerList');
  const hasQuiet = Object.prototype.hasOwnProperty.call(body, 'quietFromHour') || Object.prototype.hasOwnProperty.call(body, 'quietToHour');
  if ((hasAlerts && typeof body.offerAlerts !== 'boolean') || (hasList && typeof body.offerList !== 'boolean')) {
    return NextResponse.json({ error: 'invalid' }, { status: 400 });
  }
  let from: number | null = null;
  let to: number | null = null;
  if (hasQuiet) {
    from = body.quietFromHour === null || body.quietFromHour === '' ? null : Number(body.quietFromHour);
    to = body.quietToHour === null || body.quietToHour === '' ? null : Number(body.quietToHour);
    const valid = (value: number | null) => value === null || (Number.isInteger(value) && value >= 0 && value <= 23);
    if (!valid(from) || !valid(to) || ((from === null) !== (to === null)) || (from !== null && from === to)) {
      return NextResponse.json({ error: 'quiet_hours' }, { status: 400 });
    }
  }
  if (body.statusAction !== undefined && body.statusAction !== 'pause' && body.statusAction !== 'resume') {
    return NextResponse.json({ error: 'invalid' }, { status: 400 });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ id: string }>(
      `SELECT id FROM "TelegramSubscriber" WHERE "telegramId" = $1 AND "subCity" IS NOT NULL FOR UPDATE`,
      [Number(session.telegramId)],
    );
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'not_registered' }, { status: 403 });
    }
    const subscriberId = rows[0].id;
    if (hasAlerts) await client.query(
      `INSERT INTO "NotificationPreference" ("subscriberId", category, enabled) VALUES ($1, 'OFFER_ALERTS', $2)
       ON CONFLICT ("subscriberId", category) DO UPDATE SET enabled = EXCLUDED.enabled`,
      [subscriberId, body.offerAlerts],
    );
    if (hasList) await client.query(
      `INSERT INTO "NotificationPreference" ("subscriberId", category, enabled) VALUES ($1, 'OFFER_LIST', $2)
       ON CONFLICT ("subscriberId", category) DO UPDATE SET enabled = EXCLUDED.enabled`,
      [subscriberId, body.offerList],
    );
    if (hasQuiet) await client.query(
      `UPDATE "TelegramSubscriber" SET "quietFromHour" = $2, "quietToHour" = $3 WHERE id = $1`,
      [subscriberId, from, to],
    );
    if (body.statusAction === 'pause') await client.query(
      `UPDATE "TelegramSubscriber" SET status = 'PAUSED', "pausedUntil" = now() + interval '30 days' WHERE id = $1`,
      [subscriberId],
    );
    if (body.statusAction === 'resume') await client.query(
      `UPDATE "TelegramSubscriber" SET status = 'ACTIVE', "pausedUntil" = NULL WHERE id = $1`,
      [subscriberId],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  return NextResponse.json({ ok: true });
}, 'mobile-tutor-settings-update');
