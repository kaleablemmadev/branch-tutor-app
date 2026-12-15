'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { sendTelegramMessage } from '@/lib/telegram';

// Only the owner of the offer's business can change applicant notes or confirm placements.
async function ownsOffer(offerId: string, telegramId: number): Promise<boolean> {
  const { rows } = await pool.query(
    `SELECT 1 FROM "TutoringOffer" t JOIN "Organization" o ON o.id = t."organizationId"
     WHERE t.id = $1 AND o."telegramUserId" = $2`,
    [offerId, telegramId],
  );
  return rows.length > 0;
}

export async function saveOwnerNote(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/business');
  const offerId = String(formData.get('offerId') ?? '');
  const tutorId = String(formData.get('tutorId') ?? '');
  const note = String(formData.get('note') ?? '').trim().slice(0, 500) || null;
  if (!(await ownsOffer(offerId, Number(session.telegramId)))) redirect('/business');
  await pool.query(
    `UPDATE "OfferApplication" a SET "ownerNote" = $3
     FROM "TelegramSubscriber" s
     WHERE s.id = a."subscriberId" AND s."telegramId" = $2 AND a."offerId" = $1`,
    [offerId, Number(tutorId), note],
  );
  // Let the tutor know about a new note, through their private bot chat.
  if (note) {
    const { rows } = await pool.query<{ name: string; title: string }>(
      `SELECT o.name, t.title FROM "TutoringOffer" t JOIN "Organization" o ON o.id = t."organizationId" WHERE t.id = $1`,
      [offerId],
    );
    if (rows[0]) {
      await sendTelegramMessage(
        Number(tutorId),
        `${rows[0].name} left a note on your application for "${rows[0].title}":\n\n${note}\n\nOpen My applications in the Branch Tutor app to reply or follow up.`,
      );
    }
  }
  revalidatePath(`/business/offers/${offerId}`);
}

export async function confirmPlacementOwner(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/business');
  const offerId = String(formData.get('offerId') ?? '');
  const tutorId = String(formData.get('tutorId') ?? '');
  if (!(await ownsOffer(offerId, Number(session.telegramId)))) redirect('/business');
  await pool.query(
    `INSERT INTO "PlacementOutcome" ("subscriberId", "offerId", "ownerConfirmedAt")
     SELECT s.id, $1, now() FROM "TelegramSubscriber" s WHERE s."telegramId" = $2
     ON CONFLICT ("subscriberId", "offerId") DO UPDATE SET "ownerConfirmedAt" = now()`,
    [offerId, Number(tutorId)],
  );
  revalidatePath(`/business/offers/${offerId}`);
}
