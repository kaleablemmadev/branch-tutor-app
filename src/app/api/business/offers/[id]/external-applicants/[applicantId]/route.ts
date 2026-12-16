import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';
import { hasBusinessPermissionForOffer } from '@/lib/business-access';
import { recordOfferAuditEvent } from '@/lib/business-audit';

const allowedStages = ['NEW', 'REVIEWING', 'SHORTLISTED', 'ACCEPTED', 'REJECTED'] as const;

export const PATCH = withApiErrorHandling(async (request: Request, { params }: { params: Promise<{ id: string; applicantId: string }> }) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const { id, applicantId } = await params;
  if (!/^[0-9a-f-]{20,40}$/i.test(applicantId)) return NextResponse.json({ error: 'invalid' }, { status: 400 });
  if (!(await hasBusinessPermissionForOffer(id, Number(session.telegramId), 'applicants:manage'))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const body = await request.json().catch(() => null) as { stage?: unknown; ownerNote?: unknown } | null;
  if (!body) return NextResponse.json({ error: 'invalid' }, { status: 400 });

  if (Object.prototype.hasOwnProperty.call(body, 'ownerNote')) {
    if (typeof body.ownerNote !== 'string' || body.ownerNote.length > 500) {
      return NextResponse.json({ error: 'invalid_note' }, { status: 400 });
    }
    const note = body.ownerNote.trim().slice(0, 500) || null;
    const result = await pool.query(
      `UPDATE "ExternalTutorApplication" SET "ownerNote" = $3 WHERE id = $1 AND "offerId" = $2`,
      [applicantId, id, note],
    );
    if (!result.rowCount) return NextResponse.json({ error: 'applicant_not_found' }, { status: 404 });
    const recorded = await recordOfferAuditEvent(Number(session.telegramId), id, 'EXTERNAL_APPLICANT_NOTE_SAVED', {
      externalApplicantId: applicantId, notePresent: Boolean(note),
    });
    if (!recorded) throw new Error('Could not record external applicant note audit event.');
    return NextResponse.json({ ok: true, ownerNote: note });
  }

  const stage = body.stage;
  if (typeof stage !== 'string' || !allowedStages.includes(stage as typeof allowedStages[number])) {
    return NextResponse.json({ error: 'invalid_stage' }, { status: 400 });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `UPDATE "ExternalTutorApplication" SET "pipelineStage" = $3
       WHERE id = $1 AND "offerId" = $2 AND "pipelineStage" IS DISTINCT FROM $3`,
      [applicantId, id, stage],
    );
    if (!result.rowCount) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'not_found_or_unchanged' }, { status: 409 });
    }
    const recorded = await recordOfferAuditEvent(Number(session.telegramId), id, 'EXTERNAL_APPLICANT_STAGE_UPDATED', {
      externalApplicantId: applicantId, stage,
    }, client);
    if (!recorded) throw new Error('Could not record external applicant stage audit event.');
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  return NextResponse.json({ ok: true, stage });
}, 'mobile-external-applicant-update');
