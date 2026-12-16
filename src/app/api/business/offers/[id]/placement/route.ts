import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';
import { hasBusinessPermissionForOffer } from '@/lib/business-access';
import { recordOfferAuditEvent } from '@/lib/business-audit';
import { sendTelegramMessage } from '@/lib/telegram';

export const POST = withApiErrorHandling(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const { id: offerId } = await params;
  if (!(await hasBusinessPermissionForOffer(offerId, Number(session.telegramId), 'applicants:manage'))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const body = await request.json().catch(() => null) as { tutorId?: unknown; action?: unknown } | null;
  const tutorId = String(body?.tutorId ?? '');
  const action = body?.action;
  if (!/^\\d+$/.test(tutorId) || (action !== 'confirm' && action !== 'remind')) {
    return NextResponse.json({ error: 'invalid' }, { status: 400 });
  }

  if (action === 'confirm') {
    const client = await pool.connect();
    let notification: { title: string; tutorConfirmed: boolean } | null = null;
    try {
      await client.query('BEGIN');
      const { rows: confirmed } = await client.query<{ subscriberId: string }>(
        `INSERT INTO "PlacementOutcome" ("subscriberId", "offerId", "ownerConfirmedAt")
         SELECT s.id, $1, now() FROM "TelegramSubscriber" s
         JOIN "OfferApplication" a ON a."subscriberId" = s.id AND a."offerId" = $1 AND a.status = 'ACCEPTED'
         WHERE s."telegramId" = $2
         ON CONFLICT ("subscriberId", "offerId") DO UPDATE
           SET "ownerConfirmedAt" = now()
           WHERE "PlacementOutcome"."ownerConfirmedAt" IS NULL
         RETURNING "subscriberId"`,
        [offerId, Number(tutorId)],
      );
      if (!confirmed.length) {
        await client.query('ROLLBACK');
        return NextResponse.json({ error: 'placement_not_eligible' }, { status: 409 });
      }
      const recorded = await recordOfferAuditEvent(Number(session.telegramId), offerId, 'PLACEMENT_CONFIRMED_BY_AGENCY', { tutorTelegramId: Number(tutorId) }, client);
      if (!recorded) throw new Error('Could not record placement confirmation');
      const { rows } = await client.query<{ title: string; tutorConfirmed: boolean }>(
        `SELECT t.title, p."tutorConfirmedAt" IS NOT NULL AS "tutorConfirmed"
         FROM "PlacementOutcome" p JOIN "TutoringOffer" t ON t.id = p."offerId"
         WHERE p."subscriberId" = $1 AND p."offerId" = $2`,
        [confirmed[0].subscriberId, offerId],
      );
      if (rows[0]) notification = rows[0];
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
    if (notification) {
      const message = 'The agency confirmed your placement for "' + notification.title + '". ' +
        (notification.tutorConfirmed ? 'Both sides have now confirmed the placement.' : 'Please confirm your side in Branch Tutor to complete the placement.');
      await sendTelegramMessage(Number(tutorId), message).catch((error) => console.error('Could not notify tutor:', error));
    }
    return NextResponse.json({ ok: true, action });
  }

  const client = await pool.connect();
  let notification: { tutorTelegramId: string; title: string; organizationName: string } | null = null;
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`agency-placement-reminder:${offerId}:${tutorId}`]);
    const { rows } = await client.query<{ actorRef: string; tutorTelegramId: string; title: string; organizationName: string }>(
      `SELECT actor."auditRef" AS "actorRef", tutor."telegramId"::text AS "tutorTelegramId",
              t.title, o.name AS "organizationName"
       FROM "TelegramSubscriber" actor
       JOIN "TutoringOffer" t ON t.id = $1
       JOIN "Organization" o ON o.id = t."organizationId"
       JOIN "TelegramSubscriber" tutor ON tutor."telegramId" = $2
       JOIN "OfferApplication" a ON a."subscriberId" = tutor.id AND a."offerId" = t.id AND a.status = 'ACCEPTED'
       JOIN "PlacementOutcome" p ON p."subscriberId" = tutor.id AND p."offerId" = t.id
       WHERE actor."telegramId" = $3 AND actor."auditRef" IS NOT NULL
         AND p."ownerConfirmedAt" IS NOT NULL AND p."tutorConfirmedAt" IS NULL`,
      [offerId, Number(tutorId), Number(session.telegramId)],
    );
    const placement = rows[0];
    if (placement) {
      const inserted = await client.query(
        `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef", metadata)
         SELECT $1, 'AGENCY', 'PLACEMENT_REMINDER_SENT_BY_AGENCY', 'OFFER',
           CASE WHEN $2::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN $2::uuid ELSE NULL END,
           jsonb_build_object('offerId', $2, 'targetTutorTelegramId', $3::text)
         WHERE NOT EXISTS (
           SELECT 1 FROM "AuditEvent" e WHERE e.action = 'PLACEMENT_REMINDER_SENT_BY_AGENCY'
             AND e.metadata->>'offerId' = $2 AND e.metadata->>'targetTutorTelegramId' = $3::text
             AND e."createdAt" > now() - interval '24 hours'
         ) RETURNING id`,
        [placement.actorRef, offerId, Number(tutorId)],
      );
      if (inserted.rowCount) notification = placement;
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  if (!notification) return NextResponse.json({ error: 'reminder_unavailable' }, { status: 409 });
  await sendTelegramMessage(Number(notification.tutorTelegramId),
    `${notification.organizationName} is following up on your accepted placement for "${notification.title}". Please confirm your side in Branch Tutor so the placement can be completed.`);
  return NextResponse.json({ ok: true, action });
}, 'business-placement-action');
