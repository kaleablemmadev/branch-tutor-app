import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';
import { getBusinessAccess, BUSINESS_PERMISSIONS } from '@/lib/business-access';
import { recordBusinessAuditEvent } from '@/lib/business-audit';
import { sendTelegramMessage } from '@/lib/telegram';

async function ownerAccess(telegramId: number) {
  const access = await getBusinessAccess(telegramId);
  return access?.isOwner ? access : null;
}

export const GET = withApiErrorHandling(async () => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const access = await ownerAccess(Number(session.telegramId));
  if (!access) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const { rows: members } = await pool.query(
    `SELECT m.id, m."telegramUserId"::text AS "telegramUserId",
            COALESCE(NULLIF(s."firstName", ''), NULLIF(s.username, ''), 'Telegram user') AS "displayName",
            s.username, m.permissions, m."createdAt", m."revokedAt"
     FROM "OrganizationMember" m LEFT JOIN "TelegramSubscriber" s ON s."telegramId" = m."telegramUserId"
     WHERE m."organizationId" = $1 ORDER BY m."createdAt" DESC LIMIT 100`,
    [access.organizationId],
  );
  const active = members.filter((member) => !member.revokedAt).length;
  return NextResponse.json({ members, counts: { active, revoked: members.length - active }, permissions: BUSINESS_PERMISSIONS }, { headers: { 'Cache-Control': 'no-store' } });
}, 'business-team');

export const POST = withApiErrorHandling(async (request: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const telegramId = Number(session.telegramId);
  const access = await ownerAccess(telegramId);
  if (!access) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const body = await request.json().catch(() => null) as { telegramUserId?: unknown; permissions?: unknown } | null;
  const rawId = String(body?.telegramUserId ?? '').trim();
  const targetId = Number(rawId);
  const permissions = Array.isArray(body?.permissions)
    ? [...new Set(body.permissions.filter((value): value is string => typeof value === 'string' && (BUSINESS_PERMISSIONS as readonly string[]).includes(value)))]
    : [];
  if (!/^\d{5,15}$/.test(rawId) || !Number.isSafeInteger(targetId) || targetId <= 0 || targetId === telegramId || !permissions.length) {
    return NextResponse.json({ error: 'invalid' }, { status: 400 });
  }
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO "OrganizationMember" (id, "organizationId", "telegramUserId", permissions, "invitedByTelegramId")
     VALUES ($1,$2,$3,$4::text[],$5)
     ON CONFLICT ("organizationId", "telegramUserId")
     DO UPDATE SET permissions = EXCLUDED.permissions, "invitedByTelegramId" = EXCLUDED."invitedByTelegramId",
                   "createdAt" = now(), "revokedAt" = NULL
     RETURNING id`,
    [randomUUID(), access.organizationId, targetId, permissions, telegramId],
  );
  await recordBusinessAuditEvent(telegramId, access.organizationId, 'TEAM_MEMBER_ADDED_OR_UPDATED', 'TEAM_MEMBER', rows[0]?.id ?? null, { targetTelegramId: targetId, permissions });
  await sendTelegramMessage(targetId, `You have been granted access to a Branch Tutor business workspace. Your permissions: \${permissions.join(', ')}. If you were not expecting this access, contact the workspace owner.`)
    .catch((error) => console.error('Could not notify business teammate:', error));
  return NextResponse.json({ ok: true, memberId: rows[0]?.id });
}, 'business-team-add');

export const PATCH = withApiErrorHandling(async (request: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const telegramId = Number(session.telegramId);
  const access = await ownerAccess(telegramId);
  if (!access) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const body = await request.json().catch(() => null) as { memberId?: unknown; permissions?: unknown } | null;
  const memberId = typeof body?.memberId === 'string' ? body.memberId.trim() : '';
  const permissions = Array.isArray(body?.permissions)
    ? [...new Set(body.permissions.filter((value): value is string => typeof value === 'string' && (BUSINESS_PERMISSIONS as readonly string[]).includes(value)))]
    : [];
  if (!memberId || !permissions.length) return NextResponse.json({ error: 'invalid' }, { status: 400 });
  const { rowCount } = await pool.query(
    `UPDATE "OrganizationMember" SET permissions = $3::text[]
     WHERE id = $1 AND "organizationId" = $2 AND "revokedAt" IS NULL`,
    [memberId, access.organizationId, permissions],
  );
  if (!rowCount) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  await recordBusinessAuditEvent(telegramId, access.organizationId, 'TEAM_MEMBER_PERMISSIONS_UPDATED', 'TEAM_MEMBER', memberId, { permissions });
  const { rows } = await pool.query<{ telegramUserId: string }>(
    'SELECT "telegramUserId"::text AS "telegramUserId" FROM "OrganizationMember" WHERE id = $1 AND "organizationId" = $2',
    [memberId, access.organizationId],
  );
  if (rows[0]) await sendTelegramMessage(Number(rows[0].telegramUserId), `Your Branch Tutor business workspace permissions were updated: \${permissions.join(', ')}.`)
    .catch((error) => console.error('Could not notify business teammate:', error));
  return NextResponse.json({ ok: true });
}, 'business-team-permissions');

export const DELETE = withApiErrorHandling(async (request: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const telegramId = Number(session.telegramId);
  const access = await ownerAccess(telegramId);
  if (!access) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const body = await request.json().catch(() => null) as { memberId?: unknown } | null;
  const memberId = typeof body?.memberId === 'string' ? body.memberId.trim() : '';
  if (!memberId) return NextResponse.json({ error: 'invalid' }, { status: 400 });
  const { rowCount } = await pool.query(
    `UPDATE "OrganizationMember" SET "revokedAt" = now()
     WHERE id = $1 AND "organizationId" = $2 AND "revokedAt" IS NULL`,
    [memberId, access.organizationId],
  );
  if (!rowCount) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  await recordBusinessAuditEvent(telegramId, access.organizationId, 'TEAM_MEMBER_ACCESS_REVOKED', 'TEAM_MEMBER', memberId);
  const { rows } = await pool.query<{ telegramUserId: string }>(
    'SELECT "telegramUserId"::text AS "telegramUserId" FROM "OrganizationMember" WHERE id = $1 AND "organizationId" = $2',
    [memberId, access.organizationId],
  );
  if (rows[0]) await sendTelegramMessage(Number(rows[0].telegramUserId), 'Your access to a Branch Tutor business workspace has been revoked.')
    .catch((error) => console.error('Could not notify business teammate:', error));
  return NextResponse.json({ ok: true });
}, 'business-team-revoke');
