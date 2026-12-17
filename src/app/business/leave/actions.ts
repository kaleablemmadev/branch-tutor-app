'use server';

import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { getSession, SESSION_COOKIE } from '@/lib/session';
import { deleteBusinessNow as deleteBusinessRecord } from '@/lib/account-deletion';
import { requestBusinessLeave } from '@/lib/business-tools';

export async function submitBusinessLeaveRequest(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/business/leave');
  const result = await requestBusinessLeave(
    Number(session.telegramId),
    String(formData.get('reasonCode') ?? ''),
    String(formData.get('reasonText') ?? '') || null,
  );
  if (!result.ok && result.error === 'owner') redirect('/business');
  if (!result.ok && result.error === 'reason') redirect('/business/leave?error=reason');
  revalidatePath('/business/leave');
  revalidatePath('/business');
  if (!result.ok) redirect('/business/leave?error=pending');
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
