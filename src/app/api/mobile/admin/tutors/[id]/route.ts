import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';

export const PATCH = withApiErrorHandling(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const session = await getSession();
  const adminId = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);
  if (!session || !adminId || Number(session.telegramId) !== adminId) {
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }

  const body = await request.json().catch(() => null) as { status?: unknown; reason?: unknown } | null;
  if (!body || !['ACTIVE', 'PAUSED'].includes(String(body.status))) {
    return NextResponse.json({ error: 'invalid_status' }, { status: 400 });
  }
  const status = body.status as 'ACTIVE' | 'PAUSED';
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 250) : '';
  if (status === 'PAUSED' && reason.length < 5) {
    return NextResponse.json({ error: 'reason_required' }, { status: 400 });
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

    const { rows } = await client.query<{ id: string; status: string }>(
      `UPDATE "TelegramSubscriber"
       SET status = $2::"SubscriberStatus"
       WHERE id = $1 AND status IN ('ACTIVE','PAUSED') AND status <> $2::"SubscriberStatus"
       RETURNING id, status::text AS status`,
      [id, status],
    );
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'tutor_not_found_or_unchanged' }, { status: 409 });
    }

    await client.query(
      `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef", metadata)
       VALUES ($1::uuid, 'ADMIN', $2, 'TUTOR', $3::uuid, $4::jsonb)`,
      [admins[0].auditRef, status === 'PAUSED' ? 'TUTOR_ACCOUNT_PAUSED' : 'TUTOR_ACCOUNT_REACTIVATED',
        id, JSON.stringify({ subscriberId: id, adminTelegramId: adminId, reason: status === 'PAUSED' ? reason : null })],
    );
    await client.query('COMMIT');
    return NextResponse.json({ ok: true, id, status });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}, 'mobile-admin-tutor-status');
