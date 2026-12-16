import { withApiErrorHandling } from '@/lib/api-handler';
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';

export const PATCH = withApiErrorHandling(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const session = await getSession();
  const adminId = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);
  if (!session || !adminId || Number(session.telegramId) !== adminId) {
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }
  const body = await request.json().catch(() => null) as { status?: unknown } | null;
  if (body?.status !== 'REVIEWED' && body?.status !== 'DISMISSED') {
    return NextResponse.json({ error: 'invalid_status' }, { status: 400 });
  }
  const { id } = await params;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: admins } = await client.query<{ auditRef: string }>(
      'SELECT "auditRef"::text AS "auditRef" FROM "TelegramSubscriber" WHERE "telegramId" = $1 LIMIT 1',
      [adminId],
    );
    if (!admins[0]?.auditRef) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'admin_identity_missing' }, { status: 403 });
    }
    const { rows } = await client.query<{ id: string; offerId: string | null; organizationId: string | null }>(
      `UPDATE "Report" SET status = $2 WHERE id = $1 AND status = 'OPEN'
       RETURNING id, "offerId", "organizationId"`,
      [id, body.status],
    );
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'report_not_open' }, { status: 409 });
    }
    await client.query(
      `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", metadata)
       VALUES ($1::uuid, 'ADMIN', $2, 'REPORT', $3::jsonb)`,
      [admins[0].auditRef, body.status === 'REVIEWED' ? 'REPORT_REVIEWED' : 'REPORT_DISMISSED',
        JSON.stringify({ reportId: rows[0].id, offerId: rows[0].offerId, organizationId: rows[0].organizationId })],
    );
    await client.query('COMMIT');
    return NextResponse.json({ ok: true, status: body.status });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}, 'mobile-admin-report-update');
