'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { referralCode } from '@/lib/features';

export async function reportOffer(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor');
  const offerId = String(formData.get('offerId') ?? '');
  const reason = String(formData.get('reason') ?? '').trim().slice(0, 500);
  if (!offerId || reason.length < 5) redirect(`/tutor/offers/${offerId}?error=report`);
  await pool.query(
    `INSERT INTO "Report" ("reporterTelegramId", "offerId", reason) VALUES ($1, $2, $3)`,
    [Number(session.telegramId), offerId, reason],
  );
  redirect(`/tutor/offers/${offerId}?reported=1`);
}

export async function confirmPlacementTutor(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor/applications');
  const offerId = String(formData.get('offerId') ?? '');
  await pool.query(
    `INSERT INTO "PlacementOutcome" ("subscriberId", "offerId", "tutorConfirmedAt")
     SELECT s.id, $2, now() FROM "TelegramSubscriber" s WHERE s."telegramId" = $1
     ON CONFLICT ("subscriberId", "offerId") DO UPDATE SET "tutorConfirmedAt" = now()`,
    [Number(session.telegramId), offerId],
  );
  revalidatePath('/tutor/applications');
}

export async function saveQuietHours(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor/settings');
  const from = String(formData.get('from') ?? '');
  const to = String(formData.get('to') ?? '');
  const f = from === '' ? null : Number(from);
  const t = to === '' ? null : Number(to);
  const valid = (n: number | null) => n === null || (Number.isInteger(n) && n >= 0 && n <= 23);
  if (!valid(f) || !valid(t) || (f === null) !== (t === null)) redirect('/tutor/settings?error=quiet');
  await pool.query(
    `UPDATE "TelegramSubscriber" SET "quietFromHour" = $2, "quietToHour" = $3 WHERE "telegramId" = $1`,
    [Number(session.telegramId), f, t],
  );
  revalidatePath('/tutor/settings');
}

// Creates this tutor's referral code once, so it can be shared.
export async function ensureReferralCode(telegramId: number): Promise<string> {
  const code = referralCode(telegramId);
  await pool.query(
    `INSERT INTO "Referral" (code, "referrerTelegramId") VALUES ($1, $2) ON CONFLICT (code) DO NOTHING`,
    [code, telegramId],
  );
  return code;
}
