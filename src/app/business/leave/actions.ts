'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { getSession } from '@/lib/session';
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
    await notifyAdmin(`Business leave request submitted\\nOrganization: ${access.name}\\nReason: ${reasonCode}${reasonText ? `\\nNote: ${reasonText}` : ''}\\nReview it with /leaverequests in the Branch Tutor bot.`);
  }
  revalidatePath('/business/leave');
  revalidatePath('/business');
  if (!rows.length) redirect('/business/leave?error=pending');
  redirect('/business/leave?submitted=1');
}
