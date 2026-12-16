import { withApiErrorHandling } from '@/lib/api-handler';
import { NextResponse } from 'next/server';
import { pool } from '@/lib/db';
import { canSeeOfferSql } from '@/lib/early-access';
import { getSession } from '@/lib/session';
import { sendTelegramMessage } from '@/lib/telegram';

// A tutor applies to an open offer. The bot then sends the business owner the structured card.
export const POST = withApiErrorHandling(async (request: Request) => {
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
       AND (
         s."seferId" IS NULL
         OR t."seferId" = s."seferId"
         OR EXISTS (
           SELECT 1 FROM "SeferNeighbour" n
           WHERE n."seferId" = s."seferId" AND n."neighbourId" = t."seferId"
         )
       )
       AND NOT EXISTS (
         SELECT 1 FROM "SeferExclusion" x
         WHERE x."subscriberId" = s.id AND x."seferId" = t."seferId" AND x.kind = 'TOO_FAR'
       )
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

  const { rows: recipients } = await pool.query<{
    ownerTelegramId: string; tutorName: string; offerTitle: string; organizationName: string;
  }>(
    `SELECT o."telegramUserId"::text AS "ownerTelegramId",
            COALESCE(NULLIF(s."firstName", ''), 'A tutor') AS "tutorName",
            t.title AS "offerTitle", o.name AS "organizationName"
     FROM "OfferApplication" a
     JOIN "TelegramSubscriber" s ON s.id = a."subscriberId"
     JOIN "TutoringOffer" t ON t.id = a."offerId"
     JOIN "Organization" o ON o.id = t."organizationId"
     WHERE a."offerId" = $1 AND s."telegramId" = $2`,
    [offerId, Number(session.telegramId)],
  );
  if (recipients[0]?.ownerTelegramId) {
    await sendTelegramMessage(
      Number(recipients[0].ownerTelegramId),
      `New tutor application for "${recipients[0].offerTitle}" at ${recipients[0].organizationName}. ${recipients[0].tutorName} has applied. Open your Branch Tutor business workspace to review the applicant.`,
    ).catch((error) => console.error('Could not notify business about web application:', error));
  }
  return NextResponse.json({ ok: true });
}, 'applications');