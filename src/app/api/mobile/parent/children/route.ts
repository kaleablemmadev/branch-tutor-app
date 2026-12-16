import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';

export const GET = withApiErrorHandling(async () => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const { rows: parents } = await pool.query<{ id: string }>('SELECT id FROM "Parent" WHERE "telegramId" = $1 LIMIT 1', [Number(session.telegramId)]);
  if (!parents[0]) return NextResponse.json({ error: 'not_registered' }, { status: 403 });
  const { rows } = await pool.query(
    `SELECT c.id, c.name, c."createdAt",
            (SELECT count(*)::int FROM "ParentRequest" r WHERE r."childId" = c.id AND r."parentId" = c."parentId") AS "requestCount"
     FROM "ParentChild" c WHERE c."parentId" = $1 ORDER BY c."createdAt" ASC`,
    [parents[0].id],
  );
  return NextResponse.json({ children: rows }, { headers: { 'Cache-Control': 'no-store' } });
}, 'mobile-parent-children');

export const POST = withApiErrorHandling(async (request: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const body = await request.json().catch(() => null) as { name?: unknown } | null;
  const name = typeof body?.name === 'string' ? body.name.trim().replace(/\s+/g, ' ').slice(0, 60) : '';
  if (!name) return NextResponse.json({ error: 'name' }, { status: 400 });
  const { rows: parents } = await pool.query<{ id: string; auditRef: string }>('SELECT id, "auditRef" FROM "Parent" WHERE "telegramId" = $1 LIMIT 1', [Number(session.telegramId)]);
  if (!parents[0]) return NextResponse.json({ error: 'not_registered' }, { status: 403 });
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO "ParentChild" (id, "parentId", name) VALUES (gen_random_uuid()::text, $1, $2) RETURNING id, name`,
    [parents[0].id, name],
  );
  await pool.query(
    `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef") VALUES ($1, 'PARENT', 'CHILD_PROFILE_CREATED', 'PARENT_CHILD', $2)`,
    [parents[0].auditRef, rows[0].id],
  );
  return NextResponse.json({ child: rows[0] }, { status: 201 });
}, 'mobile-parent-child-create');
