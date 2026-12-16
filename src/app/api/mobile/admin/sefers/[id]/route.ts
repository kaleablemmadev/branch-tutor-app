import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';
import { sendTelegramMessage } from '@/lib/telegram';

export const PATCH = withApiErrorHandling(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const session = await getSession();
  const adminId = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);
  if (!session || !adminId || Number(session.telegramId) !== adminId) {
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }
  const body = await request.json().catch(() => null) as { status?: unknown } | null;
  if (body?.status !== 'APPROVED' && body?.status !== 'REJECTED') {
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
    const { rows } = await client.query<{ id: string; name: string; subCity: string; proposedByTelegramId: string | null }>(
      `UPDATE "Sefer" SET status = $2
       WHERE id = $1 AND status = 'PENDING'
       RETURNING id, name, "subCity", "proposedByTelegramId"::text AS "proposedByTelegramId"`,
      [id, body.status],
    );
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'proposal_not_pending' }, { status: 409 });
    }
    await client.query(
      `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", metadata)
       VALUES ($1::uuid, 'ADMIN', $2, 'SEFER', $3::jsonb)`,
      [admins[0].auditRef, body.status === 'APPROVED' ? 'SEFER_APPROVED' : 'SEFER_REJECTED',
        JSON.stringify({ seferId: rows[0].id, name: rows[0].name, subCity: rows[0].subCity })],
    );
    await client.query('COMMIT');
    if (rows[0].proposedByTelegramId) {
      const message = body.status === 'APPROVED'
        ? 'Your sefer suggestion “' + rows[0].name + '” in ' + rows[0].subCity + ' has been approved.'
        : 'Your sefer suggestion “' + rows[0].name + '” in ' + rows[0].subCity + ' was not approved.';
      await sendTelegramMessage(Number(rows[0].proposedByTelegramId), message)
        .catch((error) => console.error('Sefer decision was saved, but the proposer notification failed:', error));
    }
    return NextResponse.json({ ok: true, status: body.status });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}, 'mobile-admin-sefer-update');
