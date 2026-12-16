import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';

export const PATCH = withApiErrorHandling(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const { id } = await params;
  const body = await request.json().catch(() => null) as { name?: unknown } | null;
  const name = typeof body?.name === 'string' ? body.name.trim().replace(/\\s+/g, ' ').slice(0, 60) : '';
  if (!id || !name) return NextResponse.json({ error: 'name' }, { status: 400 });
  const client = await pool.connect();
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
    const { rows } = await client.query<{ id: string; name: string }>(
      `UPDATE "ParentChild" SET name = $3, "updatedAt" = now()
       WHERE id = $1 AND "parentId" = $2 RETURNING id, name`,
      [id, parents[0].id, name],
    );
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'not_found' }, { status: 404 });
    }
    await client.query(
      `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
       VALUES ($1, 'PARENT', 'CHILD_PROFILE_RENAMED', 'PARENT_CHILD', $2)`,
      [parents[0].auditRef, id],
    );
    await client.query('COMMIT');
    return NextResponse.json({ child: rows[0] });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally { client.release(); }
}, 'mobile-parent-child-rename');

export const DELETE = withApiErrorHandling(async (_request: Request, { params }: { params: Promise<{ id: string }> }) => {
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
    if (!parents[0]) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'not_registered' }, { status: 403 });
    }
    const { rows } = await client.query<{ id: string }>(
      `DELETE FROM "ParentChild" c WHERE c.id = $1 AND c."parentId" = $2
       AND NOT EXISTS (SELECT 1 FROM "ParentRequest" r WHERE r."childId" = c.id AND r."parentId" = $2)
       RETURNING c.id`,
      [id, parents[0].id],
    );
    if (!rows[0]) {
      const { rows: existing } = await client.query<{ id: string }>(
        'SELECT id FROM "ParentChild" WHERE id = $1 AND "parentId" = $2',
        [id, parents[0].id],
      );
      await client.query('ROLLBACK');
      return NextResponse.json({ error: existing[0] ? 'child_has_requests' : 'not_found' }, { status: existing[0] ? 409 : 404 });
    }
    await client.query(
      `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
       VALUES ($1, 'PARENT', 'CHILD_PROFILE_DELETED', 'PARENT_CHILD', $2)`,
      [parents[0].auditRef, id],
    );
    await client.query('COMMIT');
    return NextResponse.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally { client.release(); }
}, 'mobile-parent-child-delete');
