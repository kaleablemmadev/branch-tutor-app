import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';
import { hasBusinessPermissionForOffer } from '@/lib/business-access';
import { recordOfferAuditEvent } from '@/lib/business-audit';
import { sendTelegramMessage } from '@/lib/telegram';

const allowedStages = ['NEW', 'REVIEWING', 'SHORTLISTED', 'ACCEPTED', 'REJECTED'] as const;
export const PATCH = withApiErrorHandling(async (request: Request, { params }: { params: Promise<{ id: string; tutorId: string }> }) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const { id, tutorId } = await params;
  const body = await request.json().catch(() => null) as { stage?: unknown; ownerNote?: unknown } | null;
  if (!/^\\d+$/.test(tutorId)) return NextResponse.json({ error: 'invalid' }, { status: 400 });
  if (!(await hasBusinessPermissionForOffer(id, Number(session.telegramId), 'applicants:manage'))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  if (body && Object.prototype.hasOwnProperty.call(body, 'ownerNote')) {
    if (typeof body.ownerNote !== 'string' || body.ownerNote.length > 500) {
      return NextResponse.json({ error: 'invalid_note' }, { status: 400 });
    }
    const note = body.ownerNote.trim().slice(0, 500) || null;
    const { rows } = await pool.query<{ title: string; organizationName: string }>(
      `UPDATE "OfferApplication" a SET "ownerNote" = $3
       FROM "TelegramSubscriber" s, "TutoringOffer" t, "Organization" o
       WHERE s.id = a."subscriberId" AND s."telegramId" = $2 AND a."offerId" = $1
         AND t.id = a."offerId" AND o.id = t."organizationId"
       RETURNING t.title, o.name AS "organizationName"`,
      [id, Number(tutorId), note],
    );
    if (!rows[0]) return NextResponse.json({ error: 'applicant_not_found' }, { status: 404 });
    await recordOfferAuditEvent(Number(session.telegramId), id, 'APPLICANT_NOTE_SAVED', { targetTutorTelegramId: Number(tutorId), notePresent: Boolean(note) });
    if (note) await sendTelegramMessage(Number(tutorId),
      `${rows[0].organizationName} left a note on your application for "${rows[0].title}":\\n\\n${note}\\n\\nOpen My applications in Branch Tutor to follow up.`)
      .catch((error) => console.error('Could not notify tutor about applicant note:', error));
    return NextResponse.json({ ok: true, ownerNote: note });
  }
  const stage = body?.stage;
  if (typeof stage !== 'string' || !allowedStages.includes(stage as typeof allowedStages[number])) {
    return NextResponse.json({ error: 'invalid' }, { status: 400 });
  }
  const status = stage === 'ACCEPTED' ? 'ACCEPTED' : stage === 'REJECTED' ? 'REJECTED' : 'PENDING';
  const client = await pool.connect();
  let message: string | null = null;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ title: string; ownerName: string }>(
      `UPDATE "OfferApplication" a
       SET "pipelineStage" = $3, status = $4,
           "decidedAt" = CASE WHEN $4 IN ('ACCEPTED','REJECTED') THEN now() ELSE NULL END
       FROM "TelegramSubscriber" s, "TutoringOffer" t, "Organization" o
       WHERE s.id = a."subscriberId" AND s."telegramId" = $2 AND a."offerId" = $1
         AND t.id = a."offerId" AND o.id = t."organizationId"
         AND (a.status = 'PENDING' OR $4 = a.status)
       RETURNING t.title, o.name AS "ownerName"`,
      [id, Number(tutorId), stage, status],
    );
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'not_found_or_decided' }, { status: 409 });
    }
    const recorded = await recordOfferAuditEvent(Number(session.telegramId), id, 'APPLICANT_STAGE_UPDATED', { tutorTelegramId: Number(tutorId), stage }, client);
    if (!recorded) throw new Error('Could not record applicant stage audit event');
    await client.query('COMMIT');
    if (status === 'ACCEPTED') message = `Good news, ${rows[0].ownerName} accepted your application for "${rows[0].title}". Open Branch Tutor → My applications to review the placement and confirm your side.`;
    else if (status === 'REJECTED') message = `${rows[0].ownerName} has marked your application for "${rows[0].title}" as not selected. You can continue exploring other tutoring opportunities in Branch Tutor.`;
    else if (stage === 'SHORTLISTED') message = `${rows[0].ownerName} shortlisted your application for "${rows[0].title}". Open Branch Tutor → My applications for updates.`;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  if (message) await sendTelegramMessage(Number(tutorId), message).catch((error) => console.error('Could not notify tutor about applicant stage:', error));
  return NextResponse.json({ ok: true, stage, status });
}, 'mobile-applicant-stage');
