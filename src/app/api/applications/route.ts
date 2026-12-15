import { NextResponse } from 'next/server';
import { pool } from '@/lib/db';
import { canSeeOfferSql } from '@/lib/early-access';
import { getSession } from '@/lib/session';

// A tutor applies to an open offer. The bot then sends the business owner the structured card.
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as { offerId?: string };
  const offerId = String(body.offerId ?? '');
  if (!offerId) return NextResponse.json({ error: 'offer' }, { status: 400 });

  // Only a registered tutor with a phone number, applying to an open offer they are allowed to see.
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO "OfferApplication" ("subscriberId", "offerId")
     SELECT s.id, t.id
     FROM "TelegramSubscriber" s
     JOIN "TutoringOffer" t ON t.id = $2 AND t.status = 'OPEN'
       AND ${canSeeOfferSql('t', '$1::bigint')}
     JOIN "Organization" o ON o.id = t."organizationId" AND o.status IN ('ACTIVE', 'TRIAL')
     WHERE s."telegramId" = $1
       AND s."subCity" IS NOT NULL
       AND s."phoneNumber" IS NOT NULL
       AND (t."preferredTutorGender" IS NULL OR t."preferredTutorGender" = 'ANY' OR t."preferredTutorGender" = s.gender)
     ON CONFLICT ("subscriberId", "offerId") DO NOTHING
     RETURNING "offerId"`,
    [Number(session.telegramId), offerId],
  );

  if (rows.length === 0) {
    const { rows: prior } = await pool.query(
      `SELECT 1 FROM "OfferApplication" a JOIN "TelegramSubscriber" s ON s.id = a."subscriberId"
       WHERE s."telegramId" = $1 AND a."offerId" = $2`,
      [Number(session.telegramId), offerId],
    );
    if (prior.length > 0) return NextResponse.json({ ok: true, already: true });
    return NextResponse.json({ error: 'unavailable' }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}
