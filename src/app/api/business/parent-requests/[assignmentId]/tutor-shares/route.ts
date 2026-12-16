import { withApiErrorHandling } from '@/lib/api-handler';
import { createHash, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { createParentNotification } from '@/lib/parent-notifications';
import { sendTelegramMessage } from '@/lib/telegram';

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

async function authorizedAssignment(assignmentId: string, telegramId: number) {
  const { rows } = await pool.query<{ id: string; requestId: string; parentId: string; status: string; gradeLevel: string; subCity: string }>(
    `SELECT a.id, a."requestId", r."parentId", a.status, r."gradeLevel", r."subCity"
     FROM "Assignment" a
     JOIN "ParentRequest" r ON r.id = a."requestId"
     JOIN "Organization" o ON o.id = a."organizationId"
     WHERE a.id = $1 AND a.status IN ('ACCEPTED','PAID') AND o.status IN ('ACTIVE','TRIAL','PENDING_APPROVAL')
       AND (o."telegramUserId" = $2 OR EXISTS (
         SELECT 1 FROM "OrganizationMember" m
         WHERE m."organizationId" = o.id AND m."telegramUserId" = $2
           AND m."revokedAt" IS NULL AND 'applicants:manage' = ANY(m.permissions)
       ))`,
    [assignmentId, telegramId],
  );
  return rows[0] ?? null;
}

export const POST = withApiErrorHandling(async (request: Request, { params }: { params: Promise<{ assignmentId: string }> }) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  const telegramId = Number(session.telegramId);
  if (!Number.isSafeInteger(telegramId) || telegramId <= 0) return NextResponse.json({ error: 'Invalid account.' }, { status: 401 });

  const { assignmentId } = await params;
  const assignment = await authorizedAssignment(assignmentId, telegramId);
  if (!assignment) return NextResponse.json({ error: 'You cannot share tutors for this assignment.' }, { status: 404 });

  let body: { subscriberId?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }); }
  const subscriberId = String(body.subscriberId ?? '').trim();
  if (!subscriberId) return NextResponse.json({ error: 'Choose a tutor.' }, { status: 400 });

  const { rows: tutors } = await pool.query<{ id: string }>(
    `SELECT id FROM "TelegramSubscriber"
     WHERE id = $1 AND status = 'ACTIVE'
       AND "subCity" = $2 AND $3 = ANY(grades)`,
    [subscriberId, assignment.subCity, assignment.gradeLevel],
  );
  if (!tutors[0]) return NextResponse.json({ error: 'That tutor is not active or does not match this request’s grade and area.' }, { status: 400 });

  const token = randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);
  const client = await pool.connect();
  let created: { id: string; expiresAt: Date } | null = null;
  try {
    await client.query('BEGIN');
    // Serialize link creation for this assignment/tutor pair. A plain
    // existence check is vulnerable to two simultaneous requests both
    // inserting an active link.
    await client.query(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
      [`parent-tutor-share:${assignmentId}:${subscriberId}`],
    );
    await client.query(
      `UPDATE "ParentTutorShare" SET "revokedAt" = now()
       WHERE "assignmentId" = $1 AND "revokedAt" IS NULL AND "expiresAt" <= now()`,
      [assignmentId],
    );
    const { rows: existing } = await client.query(
      `SELECT id FROM "ParentTutorShare"
       WHERE "assignmentId" = $1 AND "subscriberId" = $2 AND "revokedAt" IS NULL AND "expiresAt" > now()`,
      [assignmentId, subscriberId],
    );
    if (existing[0]) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'An active link already exists for this tutor. Revoke it before generating another.' }, { status: 409 });
    }
    const { rows } = await client.query<{ id: string; expiresAt: Date }>(
      `INSERT INTO "ParentTutorShare"
         ("requestId", "assignmentId", "subscriberId", "tokenHash", "createdByTelegramId", "expiresAt")
       VALUES ($1, $2, $3, $4, $5, now() + interval '14 days')
       RETURNING id, "expiresAt"`,
      [assignment.requestId, assignmentId, subscriberId, tokenHash, telegramId],
    );
    created = rows[0] ?? null;
    if (created) {
      await client.query(
        `INSERT INTO "AppNotification" ("subscriberId", type, payload, status, "sentAt")
         VALUES ($1, 'PARENT_INTRODUCTION',
                 jsonb_build_object('shareId', $2, 'gradeLevel', $3, 'subCity', $4),
                 'SENT', now())`,
        [subscriberId, created.id, assignment.gradeLevel, assignment.subCity],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  if (!created) return NextResponse.json({ error: 'Could not create the tutor introduction link.' }, { status: 500 });
  const rows = [created];
  await createParentNotification({
    parentId: assignment.parentId,
    category: 'TUTOR_INTRODUCTIONS',
    title: 'A tutor was introduced',
    message: 'An agency shared a tutor profile for your ' + assignment.gradeLevel + ' request in ' + assignment.subCity + '.',
    href: '/parent/' + assignment.requestId,
    sourceKey: 'tutor-share:' + rows[0].id,
  });
  const { rows: tutorRows } = await pool.query<{ telegramId: string; firstName: string | null }>(
    `SELECT "telegramId"::text AS "telegramId", "firstName"
     FROM "TelegramSubscriber" WHERE id = $1`,
    [subscriberId],
  );
  if (tutorRows[0]?.telegramId) {
    await sendTelegramMessage(
      Number(tutorRows[0].telegramId),
      `An agency has shared your tutor profile with a parent for a ${assignment.gradeLevel} tutoring request in ${assignment.subCity}. The parent can review your introduction through Branch Tutor.`,
    ).catch((error) => console.error('Could not notify tutor about profile sharing:', error));
  }
  return NextResponse.json({ id: rows[0].id, token, expiresAt: rows[0].expiresAt });
}, 'tutor-shares');

export const DELETE = withApiErrorHandling(async (request: Request, { params }: { params: Promise<{ assignmentId: string }> }) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  const telegramId = Number(session.telegramId);
  const { assignmentId } = await params;
  const assignment = await authorizedAssignment(assignmentId, telegramId);
  if (!assignment) return NextResponse.json({ error: 'Not found.' }, { status: 404 });

  let body: { shareId?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }); }
  const shareId = String(body.shareId ?? '').trim();
  const { rowCount } = await pool.query(
    `UPDATE "ParentTutorShare" SET "revokedAt" = now()
     WHERE id = $1 AND "assignmentId" = $2 AND "revokedAt" IS NULL`,
    [shareId, assignmentId],
  );
  if (!rowCount) return NextResponse.json({ error: 'Share link was not found or was already revoked.' }, { status: 404 });
  return NextResponse.json({ success: true });
}, 'tutor-shares');
