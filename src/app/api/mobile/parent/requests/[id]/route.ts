import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';

export const PATCH = withApiErrorHandling(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const { id } = await params;
  const body = await request.json().catch(() => null) as { status?: unknown } | null;
  const status = body?.status;
  if (status !== 'OPEN' && status !== 'CLOSED') return NextResponse.json({ error: 'status' }, { status: 400 });
  const { rows: parents } = await pool.query<{ id: string; auditRef: string }>('SELECT id, "auditRef" FROM "Parent" WHERE "telegramId" = $1 LIMIT 1', [Number(session.telegramId)]);
  if (!parents[0]) return NextResponse.json({ error: 'not_registered' }, { status: 403 });
  const { rows } = await pool.query<{ id: string }>(
    `UPDATE "ParentRequest" r SET status = $3
     WHERE r.id = $1 AND r."parentId" = $2 AND r.status = $4
       AND NOT EXISTS (SELECT 1 FROM "Assignment" a WHERE a."requestId" = r.id)
     RETURNING r.id`,
    [id, parents[0].id, status, status === 'CLOSED' ? 'OPEN' : 'CLOSED'],
  );
  if (!rows[0]) return NextResponse.json({ error: 'locked_or_not_found' }, { status: 409 });
  await pool.query(
    `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef") VALUES ($1, 'PARENT', $2, 'PARENT_REQUEST', $3)`,
    [parents[0].auditRef, status === 'CLOSED' ? 'REQUEST_CLOSED' : 'REQUEST_REOPENED', id],
  );
  return NextResponse.json({ ok: true, status });
}, 'mobile-parent-request-status');
