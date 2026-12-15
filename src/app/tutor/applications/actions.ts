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

  const client = await pool.connect();
  let rows: { offerTitle: string; ownerTelegramId: string | null; tutorName: string | null; auditRef: string | null }[] = [];
  try {
    await client.query('BEGIN');
    const result = await client.query<{
      offerTitle: string; ownerTelegramId: string | null; tutorName: string | null; auditRef: string | null;
    }>(
      `UPDATE "OfferApplication" a SET status = 'WITHDRAWN', "pipelineStage" = 'WITHDRAWN', "decidedAt" = now()
       FROM "TelegramSubscriber" s, "TutoringOffer" t, "Organization" o
       WHERE s.id = a."subscriberId" AND s."telegramId" = $1 AND a."offerId" = $2 AND a.status = 'PENDING'
         AND t.id = a."offerId" AND o.id = t."organizationId"
       RETURNING t.title AS "offerTitle", o."telegramUserId"::text AS "ownerTelegramId",
                 s."firstName" AS "tutorName", s."auditRef" AS "auditRef"`,
      [Number(session.telegramId), offerId],
    );
    rows = result.rows;
    if (rows[0]?.auditRef) {
      const audit = await client.query(
        `INSERT INTO "AuditEvent"
           ("actorRef", "actorType", action, "entityType", "entityRef", metadata)
         VALUES (
           $1, 'TUTOR', 'TUTOR_APPLICATION_WITHDRAWN', 'OFFER',
           CASE WHEN $2::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN $2::uuid ELSE NULL END,
           jsonb_build_object('offerId', $2, 'tutorTelegramId', $3::text, 'stage', 'WITHDRAWN')
         )`,
        [rows[0].auditRef, offerId, Number(session.telegramId)],
      );
      if (audit.rowCount !== 1) throw new Error('Could not record tutor withdrawal audit event');
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  if (rows[0]?.ownerTelegramId) {
    const tutorName = rows[0].tutorName || 'A tutor';
    const message = tutorName + ' withdrew their application for "' + rows[0].offerTitle + '".';
    await sendTelegramMessage(Number(rows[0].ownerTelegramId), message)
      .catch((error) => console.error('Could not notify business about withdrawn application:', error));
  }
  revalidatePath('/tutor/applications');
  revalidatePath('/business');
  revalidatePath('/business/offers/' + offerId);
  redirect('/tutor/applications?withdrawn=1');
}

export async function replyToBusinessNote(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor/applications');
  const offerId = String(formData.get('offerId') ?? '').trim();
  const reply = String(formData.get('reply') ?? '').trim().slice(0, 500);
  if (!offerId || offerId.length > 100 || !reply) redirect('/tutor/applications');

  const telegramId = Number(session.telegramId);
  const { rows: target } = await pool.query<{
    auditRef: string; ownerTelegramId: string; offerTitle: string; ownerNote: string;
  }>(
    `SELECT s."auditRef", o."telegramUserId"::text AS "ownerTelegramId",
            t.title AS "offerTitle", a."ownerNote"
     FROM "OfferApplication" a
     JOIN "TelegramSubscriber" s ON s.id = a."subscriberId"
     JOIN "TutoringOffer" t ON t.id = a."offerId"
     JOIN "Organization" o ON o.id = t."organizationId"
     WHERE s."telegramId" = $1 AND a."offerId" = $2
       AND a."ownerNote" IS NOT NULL AND s."auditRef" IS NOT NULL`,
    [telegramId, offerId],
  );
  if (!target[0]) redirect('/tutor/applications');
  await pool.query(
    `INSERT INTO "AuditEvent"
       ("actorRef", "actorType", action, "entityType", "entityRef", metadata)
     VALUES (
       $1, 'TUTOR', 'APPLICANT_NOTE_REPLIED_BY_TUTOR', 'OFFER',
       CASE WHEN $2::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN $2::uuid ELSE NULL END,
       jsonb_build_object('offerId', $2, 'tutorTelegramId', $3::text, 'noteAtReply', $4, 'reply', $5)
     )`,
    [target[0].auditRef, offerId, telegramId, target[0].ownerNote, reply],
  );
  await sendTelegramMessage(
    Number(target[0].ownerTelegramId),
    `A tutor replied to your note on "${target[0].offerTitle}":\n\n${reply}\n\nOpen the offer's applicant list in Branch Tutor to review the reply.`,
  );
  revalidatePath('/tutor/applications');
  revalidatePath(`/business/offers/${offerId}`);
  redirect('/tutor/applications?replied=1');
}
 THEN $2::uuid ELSE NULL END,
           jsonb_build_object('offerId', $2, 'tutorTelegramId', $3::text, 'stage', 'WITHDRAWN')
         )`,
        [rows[0].auditRef, offerId, Number(session.telegramId)],
      );
      if (audit.rowCount !== 1) throw new Error('Could not record tutor withdrawal audit event');
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  if (rows[0]?.ownerTelegramId) {
    await sendTelegramMessage(Number(rows[0].ownerTelegramId), `${rows[0].tutorName || 'A tutor'} withdrew their application for "${rows[0].offerTitle}".`)
      .catch((error) => console.error('Could not notify business about withdrawn application:', error));
  }
  revalidatePath('/tutor/applications');
  revalidatePath('/business');
  revalidatePath(`/business/offers/${offerId}`);
  redirect('/tutor/applications?withdrawn=1');
}

export async function replyToBusinessNote(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor/applications');
  const offerId = String(formData.get('offerId') ?? '').trim();
  const reply = String(formData.get('reply') ?? '').trim().slice(0, 500);
  if (!offerId || offerId.length > 100 || !reply) redirect('/tutor/applications');

  const telegramId = Number(session.telegramId);
  const { rows: target } = await pool.query<{
    auditRef: string; ownerTelegramId: string; offerTitle: string; ownerNote: string;
  }>(
    `SELECT s."auditRef", o."telegramUserId"::text AS "ownerTelegramId",
            t.title AS "offerTitle", a."ownerNote"
     FROM "OfferApplication" a
     JOIN "TelegramSubscriber" s ON s.id = a."subscriberId"
     JOIN "TutoringOffer" t ON t.id = a."offerId"
     JOIN "Organization" o ON o.id = t."organizationId"
     WHERE s."telegramId" = $1 AND a."offerId" = $2
       AND a."ownerNote" IS NOT NULL AND s."auditRef" IS NOT NULL`,
    [telegramId, offerId],
  );
  if (!target[0]) redirect('/tutor/applications');
  await pool.query(
    `INSERT INTO "AuditEvent"
       ("actorRef", "actorType", action, "entityType", "entityRef", metadata)
     VALUES (
       $1, 'TUTOR', 'APPLICANT_NOTE_REPLIED_BY_TUTOR', 'OFFER',
       CASE WHEN $2::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN $2::uuid ELSE NULL END,
       jsonb_build_object('offerId', $2, 'tutorTelegramId', $3::text, 'noteAtReply', $4, 'reply', $5)
     )`,
    [target[0].auditRef, offerId, telegramId, target[0].ownerNote, reply],
  );
  await sendTelegramMessage(
    Number(target[0].ownerTelegramId),
    `A tutor replied to your note on "${target[0].offerTitle}":\n\n${reply}\n\nOpen the offer's applicant list in Branch Tutor to review the reply.`,
  );
  revalidatePath('/tutor/applications');
  revalidatePath(`/business/offers/${offerId}`);
  redirect('/tutor/applications?replied=1');
}
