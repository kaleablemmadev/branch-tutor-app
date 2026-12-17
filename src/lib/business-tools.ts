import 'server-only';
import { pool } from '@/lib/db';
import { getBusinessAccess } from '@/lib/business-access';
import { validateOfferTemplate } from '@/lib/offer-template';
import { notifyAdmin } from '@/lib/telegram';

// Shared by the website and the mobile app: the offer template and the closure request.
export const LEAVE_REASONS = ['NO_TUTORS', 'NO_STUDENTS', 'PRICE', 'TECH', 'OTHER'] as const;
export type LeaveReason = typeof LEAVE_REASONS[number];

export async function getOfferTemplate(telegramId: number): Promise<{ ok: true; template: string | null } | { ok: false; error: 'access' }> {
  const access = await getBusinessAccess(telegramId);
  if (!access) return { ok: false, error: 'access' };
  const { rows } = await pool.query<{ postTemplate: string | null }>(
    `SELECT "postTemplate" FROM "Organization" WHERE id = $1`, [access.organizationId],
  );
  return { ok: true, template: rows[0]?.postTemplate ?? null };
}

export async function saveOfferTemplate(telegramId: number, raw: string): Promise<
  { ok: true } | { ok: false; error: 'permission' | 'length' | 'placeholder'; bad?: string[] }
> {
  const access = await getBusinessAccess(telegramId);
  if (!access?.permissions.includes('offers:edit')) return { ok: false, error: 'permission' };

  const template = raw.trim();
  if (template.length < 20 || template.length > 4000) return { ok: false, error: 'length' };
  const unknown = validateOfferTemplate(template);
  if (unknown.length) return { ok: false, error: 'placeholder', bad: unknown };

  await pool.query(`UPDATE "Organization" SET "postTemplate" = $2 WHERE id = $1`, [access.organizationId, template]);
  await pool.query(
    `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
     SELECT s."auditRef", 'AGENCY', 'TEMPLATE_UPDATED', 'ORGANIZATION', $2::uuid
     FROM "TelegramSubscriber" s WHERE s."telegramId" = $1`,
    [telegramId, access.organizationId],
  );
  return { ok: true };
}

export async function requestBusinessLeave(telegramId: number, reasonCode: string, reasonText: string | null): Promise<
  { ok: true } | { ok: false; error: 'owner' | 'reason' | 'pending' }
> {
  const access = await getBusinessAccess(telegramId);
  if (!access?.isOwner) return { ok: false, error: 'owner' };
  if (!(LEAVE_REASONS as readonly string[]).includes(reasonCode)) return { ok: false, error: 'reason' };

  const note = reasonText?.trim().slice(0, 500) || null;
  const { rows } = await pool.query(
    `INSERT INTO "LeaveRequest" ("organizationId", "reasonCode", "reasonText")
     SELECT $1, $2, $3
     WHERE NOT EXISTS (
       SELECT 1 FROM "LeaveRequest" WHERE "organizationId" = $1 AND status = 'PENDING'
     )
     RETURNING id`,
    [access.organizationId, reasonCode, note],
  );
  if (!rows[0]?.id) return { ok: false, error: 'pending' };
  await notifyAdmin(`Business leave request submitted\nOrganization: ${access.name}\nReason: ${reasonCode}${note ? `\nNote: ${note}` : ''}\nReview it with /leaverequests in the Branch Tutor bot.`);
  return { ok: true };
}
