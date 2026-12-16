import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';
import { hasBusinessPermissionForOffer } from '@/lib/business-access';
import { recordOfferAuditEvent } from '@/lib/business-audit';
import { sendTelegramMessage } from '@/lib/telegram';

export const PATCH = withApiErrorHandling(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const { id } = await params;
  if (!(await hasBusinessPermissionForOffer(id, session.telegramId, 'offers:edit'))) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  const body = await request.json().catch(() => null) as { status?: unknown } | null;
  if (!body || (body.status !== 'OPEN' && body.status !== 'CLOSED')) {
    return NextResponse.json({ error: 'invalid_status' }, { status: 400 });
  }

  const client = await pool.connect();
  let changed = false;
  let offer: { title: string; organizationName: string } | null = null;
  let applicants: { telegramId: string }[] = [];
  try {
    await client.query('BEGIN');
    const result = await client.query<{ title: string; organizationName: string }>(
      `UPDATE "TutoringOffer" t
       SET status = $2, "closedAt" = CASE WHEN $2 = 'CLOSED' THEN now() ELSE NULL END
       FROM "Organization" o
       WHERE t.id = $1 AND o.id = t."organizationId" AND t.status IS DISTINCT FROM $2
       RETURNING t.title, o.name AS "organizationName"`,
      [id, body.status],
    );
    changed = result.rowCount === 1;
    if (changed) {
      offer = result.rows[0];
      const recorded = await recordOfferAuditEvent(
        Number(session.telegramId), id,
        body.status === 'CLOSED' ? 'OFFER_CLOSED' : 'OFFER_REOPENED',
        {}, client,
      );
      if (!recorded) throw new Error('Could not record offer status audit event.');
      if (body.status === 'CLOSED') {
        const pending = await client.query<{ telegramId: string }>(
          `SELECT s."telegramId"::text AS "telegramId"
           FROM "OfferApplication" a
           JOIN "TelegramSubscriber" s ON s.id = a."subscriberId"
           WHERE a."offerId" = $1 AND a.status = 'PENDING'
           ORDER BY a."appliedAt" ASC`,
          [id],
        );
        applicants = pending.rows;
      }
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  if (changed && offer && body.status === 'CLOSED') {
    const message = offer.organizationName + ' has closed "' + offer.title + '". Your pending application will no longer be considered for this offer. You can continue exploring other opportunities in Branch Tutor.';
    await Promise.allSettled(applicants.map((applicant) =>
      sendTelegramMessage(Number(applicant.telegramId), message),
    ));
  }
  return NextResponse.json({ ok: true, status: body.status, changed });
}, 'mobile-business-offer-status');
