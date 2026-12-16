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
  const body = await request.json().catch(() => null) as { verified?: unknown } | null;
  if (!body || typeof body.verified !== 'boolean') return NextResponse.json({ error: 'invalid' }, { status: 400 });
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
    const { rows } = await client.query<{ id: string; name: string }>(
      `UPDATE "Organization" SET "verifiedAt" = $2
       WHERE id = $1 AND status IN ('ACTIVE','TRIAL')
       RETURNING id, name`,
      [id, body.verified ? new Date() : null],
    );
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'business_not_found' }, { status: 404 });
    }
    await client.query(
      `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", metadata)
       VALUES ($1::uuid, 'ADMIN', $2, 'ORGANIZATION', $3::jsonb)`,
      [admins[0].auditRef, body.verified ? 'BUSINESS_VERIFIED' : 'BUSINESS_VERIFICATION_REMOVED',
        JSON.stringify({ organizationId: rows[0].id, name: rows[0].name })],
    );
    await client.query('COMMIT');
    return NextResponse.json({ ok: true, verified: body.verified });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}, 'mobile-admin-business-verification');
