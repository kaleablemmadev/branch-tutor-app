'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { sendTelegramMessage } from '@/lib/telegram';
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
  const offerId = String(formData.get('offerId') ?? '').trim();
  if (!offerId || offerId.length > 100) redirect('/tutor/applications');
  const { rows: confirmed } = await pool.query<{ subscriberId: string }>(
    `INSERT INTO "PlacementOutcome" ("subscriberId", "offerId", "tutorConfirmedAt")
     SELECT s.id, $2, now() FROM "TelegramSubscriber" s
     JOIN "OfferApplication" a ON a."subscriberId" = s.id AND a."offerId" = $2 AND a.status = 'ACCEPTED'
     WHERE s."telegramId" = $1
     ON CONFLICT ("subscriberId", "offerId") DO UPDATE
       SET "tutorConfirmedAt" = now()
       WHERE "PlacementOutcome"."tutorConfirmedAt" IS NULL
     RETURNING "subscriberId"`,
    [Number(session.telegramId), offerId],
  );
  if (confirmed.length) {
    const { rows } = await pool.query<{ ownerTelegramId: string | null; title: string; ownerConfirmed: boolean }>(
      `SELECT o."telegramUserId"::text AS "ownerTelegramId", t.title,
              p."ownerConfirmedAt" IS NOT NULL AS "ownerConfirmed"
       FROM "PlacementOutcome" p
       JOIN "TutoringOffer" t ON t.id = p."offerId"
       JOIN "Organization" o ON o.id = t."organizationId"
       WHERE p."subscriberId" = $1 AND p."offerId" = $2`,
      [confirmed[0].subscriberId, offerId],
    );
    if (rows[0]?.ownerTelegramId) {
      await sendTelegramMessage(
        Number(rows[0].ownerTelegramId),
        `A tutor confirmed the placement for "${rows[0].title}". ${rows[0].ownerConfirmed ? 'Both sides have now confirmed the placement.' : 'Please confirm your side in the Branch Tutor business workspace.'}`,
      );
    }
  }
  revalidatePath('/tutor/applications');
  revalidatePath('/business');
  revalidatePath(`/business/offers/${offerId}`);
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
