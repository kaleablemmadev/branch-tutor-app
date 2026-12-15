'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { sendTelegramMessage } from '@/lib/telegram';

export async function withdrawApplication(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor/applications');
  const offerId = String(formData.get('offerId') ?? '').trim();
  if (!offerId || offerId.length > 100) redirect('/tutor/applications');
  const { rows } = await pool.query<{ offerTitle: string; ownerTelegramId: string | null; tutorName: string | null }>(
    `UPDATE "OfferApplication" a SET status = 'WITHDRAWN', "pipelineStage" = 'WITHDRAWN', "decidedAt" = now()
     FROM "TelegramSubscriber" s, "TutoringOffer" t, "Organization" o
     WHERE s.id = a."subscriberId" AND s."telegramId" = $1 AND a."offerId" = $2 AND a.status = 'PENDING'
       AND t.id = a."offerId" AND o.id = t."organizationId"
     RETURNING t.title AS "offerTitle", o."telegramUserId"::text AS "ownerTelegramId", s."firstName" AS "tutorName"`,
    [Number(session.telegramId), offerId]);
  if (rows[0]?.ownerTelegramId) {
    await sendTelegramMessage(Number(rows[0].ownerTelegramId), `${rows[0].tutorName || 'A tutor'} withdrew their application for "${rows[0].offerTitle}".`)
      .catch((error) => console.error('Could not notify business about withdrawn application:', error));
  }
  revalidatePath('/tutor/applications');
  revalidatePath('/business');
  revalidatePath(`/business/offers/${offerId}`);
  redirect('/tutor/applications?withdrawn=1');
}
