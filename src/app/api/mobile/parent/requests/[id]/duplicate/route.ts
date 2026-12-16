import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';

export const POST = withApiErrorHandling(async (_request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const { id } = await params;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: parents } = await client.query<{ id: string; auditRef: string }>(
      'SELECT id, "auditRef" FROM "Parent" WHERE "telegramId" = $1 LIMIT 1 FOR UPDATE',
      [Number(session.telegramId)],
    );
    const parent = parents[0];
    if (!parent) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'not_registered' }, { status: 403 });
    }

    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO "ParentRequest"
        (id, "parentId", "createdBy", "childId", "childName", "gradeLevel", "subCity", "locationDetail",
         "weakSubjects", "sessionsPerWeek", "budgetEtb", "preferredTutorGender", notes, status, "createdAt")
       SELECT gen_random_uuid()::text, r."parentId", 'PARENT', r."childId", r."childName", r."gradeLevel",
         r."subCity", r."locationDetail", r."weakSubjects", r."sessionsPerWeek", r."budgetEtb",
         r."preferredTutorGender", r.notes, 'OPEN', now()
       FROM "ParentRequest" r WHERE r.id = $1 AND r."parentId" = $2
       RETURNING id`,
      [id, parent.id],
    );
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'not_found' }, { status: 404 });
    }

    await client.query(
      `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
       VALUES ($1, 'PARENT', 'REQUEST_CREATED_FROM_PREVIOUS', 'PARENT_REQUEST', $2)`,
      [parent.auditRef, rows[0].id],
    );
    await client.query('COMMIT');
    return NextResponse.json({ ok: true, requestId: rows[0].id }, { status: 201 });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}, 'mobile-parent-request-duplicate');
