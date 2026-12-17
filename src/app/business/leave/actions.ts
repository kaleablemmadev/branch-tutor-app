'use server';

import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { getSession, SESSION_COOKIE } from '@/lib/session';
import { deleteBusinessNow as deleteBusinessRecord } from '@/lib/account-deletion';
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

  const result = await deleteBusinessRecord(Number(session.telegramId));
  if (!result.ok) redirect(`/business/leave?error=${result.error}`);

  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect('/?deleted=1');
}
