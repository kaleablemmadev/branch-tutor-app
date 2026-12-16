import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';
import { sendTelegramMessage } from '@/lib/telegram';

export const POST = withApiErrorHandling(async (request: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const body = await request.json().catch(() => null) as {
    requestId?: unknown; assignmentId?: unknown; rating?: unknown; category?: unknown; comment?: unknown;
  } | null;
  const requestId = typeof body?.requestId === 'string' ? body.requestId : '';
  const assignmentId = typeof body?.assignmentId === 'string' ? body.assignmentId : '';
  const rating = Number(body?.rating);
  const category = String(body?.category ?? '');
  const comment = typeof body?.comment === 'string' ? body.comment.trim().slice(0, 1000) || null : null;
  if (!requestId || !assignmentId || !Number.isInteger(rating) || rating < 1 || rating > 5 ||
      !['TUTOR_QUALITY','AGENCY_COMMUNICATION','SCHEDULING','OTHER'].includes(category)) {
    return NextResponse.json({ error: 'invalid' }, { status: 400 });
  }

  const client = await pool.connect();
  let recipient: { ownerTelegramId: string; organizationName: string; gradeLevel: string; subCity: string } | undefined;
  try {
    await client.query('BEGIN');
    const { rows: parents } = await client.query<{ id: string; auditRef: string }>(
      'SELECT id, "auditRef" FROM "Parent" WHERE "telegramId" = $1 LIMIT 1 FOR UPDATE',
      [Number(session.telegramId)],
    );
    if (!parents[0]) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'not_registered' }, { status: 403 });
    }
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO "ParentFeedback" ("parentId", "requestId", "assignmentId", rating, category, comment)
       SELECT $1, $2, a.id, $4, $5, $6 FROM "Assignment" a
       JOIN "ParentRequest" r ON r.id = a."requestId"
       WHERE a.id = $3 AND a."requestId" = $2 AND a.status = 'PLACED' AND r."parentId" = $1
       ON CONFLICT ("parentId", "assignmentId") DO UPDATE SET rating = EXCLUDED.rating,
         category = EXCLUDED.category, comment = EXCLUDED.comment, "createdAt" = now()
       RETURNING id`,
      [parents[0].id, requestId, assignmentId, rating, category, comment],
    );
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'feedback_locked' }, { status: 409 });
    }
    await client.query(
      `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
       VALUES ($1, 'PARENT', 'PLACEMENT_FEEDBACK_SUBMITTED', 'PARENT_REQUEST', $2)`,
      [parents[0].auditRef, requestId],
    );
    const { rows: recipients } = await client.query<{ ownerTelegramId: string; organizationName: string; gradeLevel: string; subCity: string }>(
      `SELECT o."telegramUserId"::text AS "ownerTelegramId", o.name AS "organizationName", r."gradeLevel", r."subCity"
       FROM "Assignment" a JOIN "Organization" o ON o.id = a."organizationId"
       JOIN "ParentRequest" r ON r.id = a."requestId" WHERE a.id = $1 AND a."requestId" = $2`,
      [assignmentId, requestId],
    );
    recipient = recipients[0];
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally { client.release(); }

  if (recipient?.ownerTelegramId) {
    const label = category.toLowerCase().replaceAll('_', ' ');
    await sendTelegramMessage(Number(recipient.ownerTelegramId),
      `New parent feedback for ${recipient.gradeLevel} tutoring in ${recipient.subCity}: ${rating}/5 for ${label}.${comment ? '\\nParent comment: ' + comment : ''}\\nOpen your Branch Tutor workspace to review the feedback.`)
      .catch((error) => console.error('Feedback was saved, but the business notification failed:', error));
  }
  return NextResponse.json({ ok: true });
}, 'mobile-parent-feedback');
