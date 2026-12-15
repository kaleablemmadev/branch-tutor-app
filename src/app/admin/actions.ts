'use server';

import { notFound } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';

// Admin-only actions. Every action checks the admin account again.
async function requireAdmin() {
  const session = await getSession();
  const adminId = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);
  if (!session || !adminId || Number(session.telegramId) !== adminId) notFound();
}

export async function setBusinessVerified(formData: FormData) {
  await requireAdmin();
  const orgId = String(formData.get('orgId') ?? '');
  const verify = String(formData.get('verify') ?? '') === '1';
  await pool.query(`UPDATE "Organization" SET "verifiedAt" = $2 WHERE id = $1`, [orgId, verify ? new Date() : null]);
  revalidatePath('/admin');
}

export async function setReportStatus(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get('id') ?? '');
  const status = String(formData.get('status') ?? '');
  if (status !== 'REVIEWED' && status !== 'DISMISSED') return;
  await pool.query(`UPDATE "Report" SET status = $2 WHERE id = $1`, [id, status]);
  revalidatePath('/admin');
}
