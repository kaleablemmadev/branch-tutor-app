'use server';

import { randomUUID } from 'node:crypto';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { BUSINESS_PERMISSIONS, getBusinessAccess } from '@/lib/business-access';
import { recordBusinessAuditEvent } from '@/lib/business-audit';

async function ownerOrganization() {
  const session = await getSession();
  if (!session) redirect('/signin?next=/business/team');
  const access = await getBusinessAccess(session.telegramId);
  if (!access?.isOwner) redirect('/business');
  return { telegramId: Number(session.telegramId), organizationId: access.organizationId };
}

function readPermissions(formData: FormData): string[] {
  const allowed = new Set<string>(BUSINESS_PERMISSIONS);
  return [...new Set(formData.getAll('permissions').map(String).filter((value) => allowed.has(value)))];
}

export async function addTeamMember(formData: FormData) {
  const owner = await ownerOrganization();
  const rawId = String(formData.get('telegramUserId') ?? '').trim();
  const telegramUserId = Number(rawId);
  const permissions = readPermissions(formData);
  if (!/^\d{5,15}$/.test(rawId) || !Number.isSafeInteger(telegramUserId) ||
      telegramUserId <= 0 || telegramUserId === owner.telegramId || permissions.length === 0) {
    redirect('/business/team?error=invalid');
  }

  const { rows: savedMembers } = await pool.query<{ id: string }>(
    `INSERT INTO "OrganizationMember"
       (id, "organizationId", "telegramUserId", permissions, "invitedByTelegramId")
     VALUES ($1,$2,$3,$4::text[],$5)
     ON CONFLICT ("organizationId", "telegramUserId")
     DO UPDATE SET permissions = EXCLUDED.permissions,
                   "invitedByTelegramId" = EXCLUDED."invitedByTelegramId",
                   "createdAt" = now(), "revokedAt" = NULL
     RETURNING id`,
    [randomUUID(), owner.organizationId, telegramUserId, permissions, owner.telegramId],
  );
  await recordBusinessAuditEvent(owner.telegramId, owner.organizationId, 'TEAM_MEMBER_ADDED_OR_UPDATED', 'TEAM_MEMBER', savedMembers[0]?.id ?? null, { targetTelegramId: telegramUserId, permissions });
  revalidatePath('/business/team');
  revalidatePath('/business');
  redirect('/business/team?saved=1');
}

export async function updateTeamMemberPermissions(formData: FormData) {
  const owner = await ownerOrganization();
  const memberId = String(formData.get('memberId') ?? '').trim();
  const permissions = readPermissions(formData);
  if (!memberId || permissions.length === 0) redirect('/business/team?error=invalid');
  const { rowCount } = await pool.query(
    `UPDATE "OrganizationMember" SET permissions = $3::text[]
     WHERE id = $1 AND "organizationId" = $2 AND "revokedAt" IS NULL`,
    [memberId, owner.organizationId, permissions],
  );
  if (rowCount) await recordBusinessAuditEvent(owner.telegramId, owner.organizationId, 'TEAM_MEMBER_PERMISSIONS_UPDATED', 'TEAM_MEMBER', memberId, { permissions });
  revalidatePath('/business/team');
  redirect('/business/team?saved=1');
}

export async function revokeTeamMember(formData: FormData) {
  const owner = await ownerOrganization();
  const memberId = String(formData.get('memberId') ?? '').trim();
  if (!memberId) redirect('/business/team');
  const { rowCount } = await pool.query(
    `UPDATE "OrganizationMember" SET "revokedAt" = now()
     WHERE id = $1 AND "organizationId" = $2 AND "revokedAt" IS NULL`,
    [memberId, owner.organizationId],
  );
  if (rowCount) await recordBusinessAuditEvent(owner.telegramId, owner.organizationId, 'TEAM_MEMBER_ACCESS_REVOKED', 'TEAM_MEMBER', memberId);
  revalidatePath('/business/team');
  revalidatePath('/business');
  redirect('/business/team?revoked=1');
}
