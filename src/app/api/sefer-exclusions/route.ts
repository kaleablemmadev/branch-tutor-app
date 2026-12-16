import { withApiErrorHandling } from '@/lib/api-handler';
import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';

// "Too far" is a tutor-level decision for the entire sefer, not just one offer.
export const POST = withApiErrorHandling(async (request: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as { offerId?: unknown };
  const offerId = typeof body.offerId === 'string' ? body.offerId.slice(0, 100) : '';
  if (!offerId) return NextResponse.json({ error: 'offer' }, { status: 400 });

  const { rows } = await pool.query<{ subscriberId: string; seferId: string }>(
    `SELECT s.id AS "subscriberId", t."seferId"
     FROM "TelegramSubscriber" s
     JOIN "TutoringOffer" t ON t.id = $2 AND t.status = 'OPEN'
     JOIN "Sefer" sf ON sf.id = t."seferId" AND sf.status = 'APPROVED'
     JOIN "Organization" o ON o.id = t."organizationId" AND o.status IN ('ACTIVE', 'TRIAL')
     WHERE s."telegramId" = $1
       AND s."subCity" IS NOT NULL
       AND (
         (s."seferId" IS NULL AND t."subCity" = s."subCity")
         OR t."seferId" = s."seferId"
         OR EXISTS (
           SELECT 1 FROM "SeferNeighbour" n
           WHERE n."seferId" = s."seferId" AND n."neighbourId" = t."seferId"
         )
       )
     LIMIT 1`,
    [Number(session.telegramId), offerId],
  );
  const match = rows[0];
  if (!match) return NextResponse.json({ error: 'unavailable' }, { status: 409 });

  await pool.query(
    `INSERT INTO "SeferExclusion" ("subscriberId", "seferId", kind)
     VALUES ($1, $2, 'TOO_FAR')
     ON CONFLICT ("subscriberId", "seferId", kind) DO NOTHING`,
    [match.subscriberId, match.seferId],
  );

  revalidatePath('/tutor');
  revalidatePath('/tutor/offers/' + offerId);
  return NextResponse.json({ ok: true, seferId: match.seferId });
}, 'sefer-exclusions');
