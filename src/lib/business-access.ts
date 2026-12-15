import 'server-only';
import { pool } from '@/lib/db';

export const BUSINESS_PERMISSIONS = [
  'offers:view',
  'offers:create',
  'offers:edit',
  'applicants:view',
  'applicants:manage',
  'invites:manage',
] as const;

export type BusinessPermission = (typeof BUSINESS_PERMISSIONS)[number];
export type BusinessAccess = {
  organizationId: string;
  name: string;
  status: string;
  isOwner: boolean;
  permissions: BusinessPermission[];
};

const OWNER_PERMISSIONS = [...BUSINESS_PERMISSIONS];

export async function getBusinessAccess(telegramId: string | number): Promise<BusinessAccess | null> {
  const id = Number(telegramId);
  if (!Number.isSafeInteger(id) || id <= 0) return null;

  const { rows: owned } = await pool.query<{ id: string; name: string; status: string }>(
    `SELECT id, name, status FROM "Organization"
     WHERE "telegramUserId" = $1 AND status IN ('ACTIVE','TRIAL','PENDING_APPROVAL')
     ORDER BY CASE WHEN status = 'ACTIVE' THEN 0 WHEN status = 'TRIAL' THEN 1 ELSE 2 END
     LIMIT 1`,
    [id],
  );
  if (owned[0]) {
    return {
      organizationId: owned[0].id,
      name: owned[0].name,
      status: owned[0].status,
      isOwner: true,
      permissions: OWNER_PERMISSIONS,
    };
  }

  const { rows: memberships } = await pool.query<{
    id: string; name: string; status: string; permissions: string[];
  }>(
    `SELECT o.id, o.name, o.status, m.permissions
     FROM "OrganizationMember" m
     JOIN "Organization" o ON o.id = m."organizationId"
     WHERE m."telegramUserId" = $1 AND m."revokedAt" IS NULL
       AND o.status IN ('ACTIVE','TRIAL','PENDING_APPROVAL')
     ORDER BY m."createdAt" DESC LIMIT 1`,
    [id],
  );
  if (!memberships[0]) return null;
  return {
    organizationId: memberships[0].id,
    name: memberships[0].name,
    status: memberships[0].status,
    isOwner: false,
    permissions: memberships[0].permissions.filter((p): p is BusinessPermission =>
      (BUSINESS_PERMISSIONS as readonly string[]).includes(p),
    ),
  };
}

export async function hasBusinessPermissionForOffer(
  offerId: string,
  telegramId: string | number,
  permission: BusinessPermission,
): Promise<boolean> {
  const id = Number(telegramId);
  const { rows } = await pool.query(
    `SELECT 1
     FROM "TutoringOffer" t
     JOIN "Organization" o ON o.id = t."organizationId"
     WHERE t.id = $1
       AND (
         o."telegramUserId" = $2
         OR EXISTS (
           SELECT 1 FROM "OrganizationMember" m
           WHERE m."organizationId" = o.id
             AND m."telegramUserId" = $2
             AND m."revokedAt" IS NULL
             AND $3 = ANY(m.permissions)
         )
       )
     LIMIT 1`,
    [offerId, id, permission],
  );
  return rows.length > 0;
}
