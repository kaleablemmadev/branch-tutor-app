'use server';

import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { getSession, SESSION_COOKIE } from '@/lib/session';
import { getBusinessAccess } from '@/lib/business-access';
import { pool } from '@/lib/db';
import { notifyAdmin } from '@/lib/telegram';

const REASONS = ['NO_TUTORS','NO_STUDENTS','PRICE','TECH','OTHER'] as const;

export async function submitBusinessLeaveRequest(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/business/leave');
  const access = await getBusinessAccess(session.telegramId);
  if (!access?.isOwner) redirect('/business');
  const reasonCode = String(formData.get('reasonCode') ?? '');
  const reasonText = String(formData.get('reasonText') ?? '').trim().slice(0, 500) || null;
  if (!REASONS.includes(reasonCode as typeof REASONS[number])) redirect('/business/leave?error=reason');

  const { rows } = await pool.query(
    `INSERT INTO "LeaveRequest" ("organizationId", "reasonCode", "reasonText")
     SELECT $1, $2, $3
     WHERE NOT EXISTS (
       SELECT 1 FROM "LeaveRequest" WHERE "organizationId" = $1 AND status = 'PENDING'
     )
     RETURNING id`,
    [access.organizationId, reasonCode, reasonText],
  );
  if (rows[0]?.id) {
    await notifyAdmin(`Business leave request submitted\nOrganization: ${access.name}\nReason: ${reasonCode}${reasonText ? `\nNote: ${reasonText}` : ''}\nReview it with /leaverequests in the Branch Tutor bot.`);
  }
  revalidatePath('/business/leave');
  revalidatePath('/business');
  if (!rows.length) redirect('/business/leave?error=pending');
  redirect('/business/leave?submitted=1');
}

// Direct delete only when the business has no history: no offers, placements or subscriptions.
// Anything with history still goes through the leave request and admin settlement.
export async function deleteBusinessNow(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/business/leave');
  if (String(formData.get('confirm') ?? '') !== 'DELETE') redirect('/business/leave?error=confirm');

  const access = await getBusinessAccess(session.telegramId);
  if (!access || !access.isOwner) redirect('/business/leave?error=owner');

  const { rows } = await pool.query<{ offers: number; placements: number; subscriptions: number }>(
    `SELECT
       (SELECT count(*)::int FROM "TutoringOffer" WHERE "organizationId" = $1) AS offers,
       (SELECT count(*)::int FROM "Assignment" WHERE "organizationId" = $1) AS placements,
       (SELECT count(*)::int FROM "Subscription" WHERE "organizationId" = $1) AS subscriptions`,
    [access.organizationId],
  );
  const h = rows[0];
  if (!h || h.offers + h.placements + h.subscriptions > 0) redirect('/business/leave?error=history');

  const telegramId = Number(session.telegramId);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`DELETE FROM "OrganizationMember" WHERE "organizationId" = $1`, [access.organizationId]);
    await client.query(`DELETE FROM "SignupChat" WHERE "telegramId" = $1`, [telegramId]);
    await client.query(`DELETE FROM "BusinessSignup" WHERE "telegramId" = $1`, [telegramId]);
    await client.query(`DELETE FROM "Organization" WHERE id = $1`, [access.organizationId]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }

  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect('/?deleted=1');
}
