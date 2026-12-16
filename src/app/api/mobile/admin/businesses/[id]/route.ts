import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';
import { OFFER_TEMPLATE_PLACEHOLDERS } from '@/lib/offer-template';

export const PATCH = withApiErrorHandling(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const session = await getSession();
  const adminId = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);
  if (!session || !adminId || Number(session.telegramId) !== adminId) {
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }
  const body = await request.json().catch(() => null) as { decision?: unknown; template?: unknown } | null;
  if (!body || !['APPROVE', 'REJECT'].includes(String(body.decision))) {
    return NextResponse.json({ error: 'invalid_decision' }, { status: 400 });
  }
  const decision = body.decision as 'APPROVE' | 'REJECT';
  const template = typeof body.template === 'string' ? body.template.trim() : '';
  if (decision === 'APPROVE') {
    if (!template || template.length > 4000) return NextResponse.json({ error: 'template_required' }, { status: 400 });
    const used = [...template.matchAll(/\{([^{}]+)\}/g)].map((match) => match[1].trim().toUpperCase().replace(/\s+/g, '_'));
    const supported = new Set<string>(OFFER_TEMPLATE_PLACEHOLDERS);
    const invalid = [...new Set(used.filter((name) => !supported.has(name)))];
    if (invalid.length) return NextResponse.json({ error: 'invalid_template_placeholders', placeholders: invalid }, { status: 400 });
  }

  const { id } = await params;
  const client = await pool.connect();
  let business: { id: string; name: string; telegramUserId: string | null } | undefined;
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
    const { rows } = await client.query<{ id: string; name: string; telegramUserId: string | null }>(
      `UPDATE "Organization"
       SET status = $2, "postTemplate" = CASE WHEN $2 = 'ACTIVE' THEN $3 ELSE "postTemplate" END
       WHERE id = $1 AND status = 'PENDING_APPROVAL'
       RETURNING id, name, "telegramUserId"::text AS "telegramUserId"`,
      [id, decision === 'APPROVE' ? 'ACTIVE' : 'REJECTED', decision === 'APPROVE' ? template : null],
    );
    business = rows[0];
    if (!business) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'business_not_pending' }, { status: 409 });
    }
    await client.query(
      `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef", metadata)
       VALUES ($1::uuid, 'ADMIN', $2, 'ORGANIZATION', $3::uuid, $4::jsonb)`,
      [admins[0].auditRef, decision === 'APPROVE' ? 'REGISTRATION_APPROVED' : 'REGISTRATION_REJECTED',
        id, JSON.stringify({ organizationId: id, name: business.name, templateUpdated: decision === 'APPROVE' })],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  if (business.telegramUserId) {
    const token = process.env.BOT_TOKEN ?? process.env.TELEGRAM_BOT_TOKEN;
    if (token) {
      const message = decision === 'APPROVE'
        ? 'Your business is approved. Welcome to NextTutor! Your offers will use the template NextTutor configured. Send /new to create your first offer, or use the app.'
        : 'Your business registration was not approved. Please contact NextTutor for more information.';
      try {
        const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ chat_id: Number(business.telegramUserId), text: message }), cache: 'no-store',
        });
        if (!response.ok) console.error('Business decision saved but Telegram notification failed.');
      } catch (error) { console.error('Business decision saved but Telegram notification failed.', error); }
    }
  }
  return NextResponse.json({ ok: true, id, status: decision === 'APPROVE' ? 'ACTIVE' : 'REJECTED' });
}, 'mobile-admin-business-signup');
