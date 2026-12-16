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
    `SELECT id, category, title, message, href, "createdAt", "readAt"
     FROM "ParentNotification" WHERE "parentId" = $1
     ORDER BY "createdAt" DESC LIMIT 100`,
    [parents[0].id],
  );
  return NextResponse.json({ notifications: rows }, { headers: { 'Cache-Control': 'no-store' } });
}, 'mobile-parent-notifications');

export const PATCH = withApiErrorHandling(async (request: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const body = await request.json().catch(() => null) as { id?: unknown; all?: unknown } | null;
  const { rows: parents } = await pool.query<{ id: string }>('SELECT id FROM "Parent" WHERE "telegramId" = $1 LIMIT 1', [Number(session.telegramId)]);
  if (!parents[0]) return NextResponse.json({ error: 'not_registered' }, { status: 403 });
  if (body?.all === true) {
    await pool.query('UPDATE "ParentNotification" SET "readAt" = now() WHERE "parentId" = $1 AND "readAt" IS NULL', [parents[0].id]);
  } else if (typeof body?.id === 'string' && body.id.length <= 100) {
    const result = await pool.query(
      'UPDATE "ParentNotification" SET "readAt" = now() WHERE id = $1 AND "parentId" = $2 AND "readAt" IS NULL',
      [body.id, parents[0].id],
    );
    if (!result.rowCount) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  } else return NextResponse.json({ error: 'invalid' }, { status: 400 });
  return NextResponse.json({ ok: true });
}, 'mobile-parent-notifications-update');
