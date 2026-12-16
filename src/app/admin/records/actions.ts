'use server';

import { notFound } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';

// Admin actions for paused offers, matching the bot's /resumeoffer and /closeoffer.
async function requireAdmin() {
  const session = await getSession();
  const adminId = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);
  if (!session || !adminId || Number(session.telegramId) !== adminId) notFound();
}

function offerId(formData: FormData): string {
  const id = String(formData.get('id') ?? '');
  if (!/^[A-Za-z0-9-]{1,64}$/.test(id)) throw new Error('Invalid offer.');
  return id;
}

// Resets the failure count so the bot reposts the offer on its next run.
export async function resumePausedOffer(formData: FormData): Promise<void> {
  await requireAdmin();
  await pool.query(`UPDATE "TutoringOffer" SET "postFailures" = 0 WHERE id = $1 AND status = 'OPEN'`, [offerId(formData)]);
  revalidatePath('/admin/records');
}

// Closes a paused offer, matching the bot's /closeoffer.
export async function closePausedOffer(formData: FormData): Promise<void> {
  await requireAdmin();
  await pool.query(`UPDATE "TutoringOffer" SET status = 'CLOSED', "closedAt" = now() WHERE id = $1 AND status = 'OPEN'`, [offerId(formData)]);
  revalidatePath('/admin/records');
}
