import { withApiErrorHandling } from '@/lib/api-handler';
import { NextResponse } from 'next/server';
import { pool } from '@/lib/db';
import { canSeeOfferSql } from '@/lib/early-access';
import { getSession } from '@/lib/session';

export const POST = withApiErrorHandling(async (request: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as { offerId?: string };
  const offerId = String(body.offerId ?? '').trim();
  if (!offerId || offerId.length > 128) return NextResponse.json({ error: 'offer' }, { status: 400 });

  const { rows } = await pool.query(
    `INSERT INTO "SavedOffer" ("subscriberId", "offerId")
     SELECT s.id, t.id
     FROM "TelegramSubscriber" s
     JOIN "TutoringOffer" t ON t.id = $2
       AND t.status = 'OPEN'
       AND ${canSeeOfferSql('t', '$1::bigint')}
     JOIN "Organization" o ON o.id = t."organizationId" AND o.status IN ('ACTIVE', 'TRIAL')
     WHERE s."telegramId" = $1 AND s.status = 'ACTIVE'
     ON CONFLICT ("subscriberId", "offerId") DO NOTHING
     RETURNING "offerId"`,
    [Number(session.telegramId), offerId],
  );
  if (rows.length) return NextResponse.json({ ok: true, saved: true });

  const { rows: existing } = await pool.query(
    `SELECT 1 FROM "SavedOffer" f
     JOIN "TelegramSubscriber" s ON s.id = f."subscriberId"
     WHERE s."telegramId" = $1 AND f."offerId" = $2`,
    [Number(session.telegramId), offerId],
  );
  if (existing.length) return NextResponse.json({ ok: true, saved: true, already: true });
  return NextResponse.json({ error: 'unavailable' }, { status: 409 });
}, 'saved-offers');
export const DELETE = withApiErrorHandling(async (request: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as { offerId?: string };
  const offerId = String(body.offerId ?? '').trim();
  if (!offerId || offerId.length > 128) return NextResponse.json({ error: 'offer' }, { status: 400 });

  await pool.query(
    `DELETE FROM "SavedOffer" f USING "TelegramSubscriber" s
     WHERE f."subscriberId" = s.id AND s."telegramId" = $1 AND f."offerId" = $2`,
    [Number(session.telegramId), offerId],
  );
  return NextResponse.json({ ok: true, saved: false });
}, 'saved-offers');