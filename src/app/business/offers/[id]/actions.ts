'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { sendTelegramMessage } from '@/lib/telegram';
import { GRADES } from '@/lib/curriculum';
import { parseSubjects } from '@/lib/tutor-rules';
import { hasBusinessPermissionForOffer, type BusinessPermission } from '@/lib/business-access';
import { recordOfferAuditEvent, recordOfferAuditEvents } from '@/lib/business-audit';

// Only the owner of the offer's business can change applicant notes or confirm placements.
async function canManageOffer(offerId: string, telegramId: number, permission: BusinessPermission): Promise<boolean> {
  return hasBusinessPermissionForOffer(offerId, telegramId, permission);
}

export async function saveOwnerNote(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/business');
  const offerId = String(formData.get('offerId') ?? '');
  const tutorId = String(formData.get('tutorId') ?? '');
  const note = String(formData.get('note') ?? '').trim().slice(0, 500) || null;
  if (!(await canManageOffer(offerId, Number(session.telegramId), 'applicants:manage'))) redirect('/business');
  await pool.query(
    `UPDATE "OfferApplication" a SET "ownerNote" = $3
     FROM "TelegramSubscriber" s
     WHERE s.id = a."subscriberId" AND s."telegramId" = $2 AND a."offerId" = $1`,
    [offerId, Number(tutorId), note],
  );
  await recordOfferAuditEvent(Number(session.telegramId), offerId, 'APPLICANT_NOTE_SAVED', { targetTutorTelegramId: Number(tutorId), notePresent: Boolean(note) });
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
  if (!(await canManageOffer(offerId, Number(session.telegramId), 'applicants:manage'))) redirect('/business');
  if (!offerId || !/^[0-9]+$/.test(tutorId)) redirect('/business');

  const client = await pool.connect();
  let notification: { title: string; tutorConfirmed: boolean } | null = null;
  try {
    await client.query('BEGIN');
    const { rows: confirmed } = await client.query<{ subscriberId: string }>(
      `INSERT INTO "PlacementOutcome" ("subscriberId", "offerId", "ownerConfirmedAt")
       SELECT s.id, $1, now() FROM "TelegramSubscriber" s
       JOIN "OfferApplication" a ON a."subscriberId" = s.id AND a."offerId" = $1 AND a.status = 'ACCEPTED'
       WHERE s."telegramId" = $2
       ON CONFLICT ("subscriberId", "offerId") DO UPDATE
         SET "ownerConfirmedAt" = now()
         WHERE "PlacementOutcome"."ownerConfirmedAt" IS NULL
       RETURNING "subscriberId"`,
      [offerId, Number(tutorId)],
    );
    if (confirmed.length) {
      const { rows } = await client.query<{ title: string; tutorConfirmed: boolean }>(
        `SELECT t.title, p."tutorConfirmedAt" IS NOT NULL AS "tutorConfirmed"
         FROM "PlacementOutcome" p
         JOIN "TutoringOffer" t ON t.id = p."offerId"
         WHERE p."subscriberId" = $1 AND p."offerId" = $2`,
        [confirmed[0].subscriberId, offerId],
      );
      if (rows[0]) {
        const recorded = await recordOfferAuditEvent(
          Number(session.telegramId),
          offerId,
          'PLACEMENT_CONFIRMED_BY_AGENCY',
          { tutorTelegramId: Number(tutorId) },
          client,
        );
        if (!recorded) throw new Error('Could not record agency placement confirmation audit event');
        notification = { title: rows[0].title, tutorConfirmed: rows[0].tutorConfirmed };
      }
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  if (notification) {
    const message = 'The agency confirmed your placement for "' + notification.title + '". ' +
      (notification.tutorConfirmed ? 'Both sides have now confirmed the placement.' : 'Please confirm your side in Branch Tutor to complete the placement.');
    await sendTelegramMessage(Number(tutorId), message)
      .catch((error) => console.error('Could not notify tutor about agency placement confirmation:', error));
  }
  revalidatePath('/business/offers/' + offerId);
  revalidatePath('/business');
  revalidatePath('/tutor/applications');
}

export async function remindTutorPlacement(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/business');
  const offerId = String(formData.get('offerId') ?? '').trim();
  const tutorId = String(formData.get('tutorId') ?? '').trim();
  if (!offerId || !/^[0-9]+$/.test(tutorId) || !(await canManageOffer(offerId, Number(session.telegramId), 'applicants:manage'))) redirect('/business');
  const client = await pool.connect();
  let notification: { tutorTelegramId: string; title: string; organizationName: string } | null = null;
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`agency-placement-reminder:${offerId}:${tutorId}`]);
    const { rows } = await client.query<{ actorRef: string; tutorTelegramId: string; title: string; organizationName: string }>(
      'SELECT actor."auditRef" AS "actorRef", tutor."telegramId"::text AS "tutorTelegramId", t.title, o.name AS "organizationName" ' +
      'FROM "TelegramSubscriber" actor JOIN "TutoringOffer" t ON t.id = $1 JOIN "Organization" o ON o.id = t."organizationId" ' +
      'JOIN "TelegramSubscriber" tutor ON tutor."telegramId" = $2 ' +
      'JOIN "OfferApplication" a ON a."subscriberId" = tutor.id AND a."offerId" = t.id AND a.status = \'ACCEPTED\' ' +
      'JOIN "PlacementOutcome" p ON p."subscriberId" = tutor.id AND p."offerId" = t.id ' +
      'WHERE actor."telegramId" = $3 AND actor."auditRef" IS NOT NULL AND p."ownerConfirmedAt" IS NOT NULL AND p."tutorConfirmedAt" IS NULL',
      [offerId, Number(tutorId), Number(session.telegramId)],
    );
    const placement = rows[0];
    if (placement) {
      const inserted = await client.query(
        'INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef", metadata) ' +
        'SELECT $1, \'AGENCY\', \'PLACEMENT_REMINDER_SENT_BY_AGENCY\', \'OFFER\', ' +
        'CASE WHEN $2::text ~* \'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$\' THEN $2::uuid ELSE NULL END, ' +
        'jsonb_build_object(\'offerId\', $2, \'targetTutorTelegramId\', $3::text) ' +
        'WHERE NOT EXISTS (SELECT 1 FROM "AuditEvent" e WHERE e.action = \'PLACEMENT_REMINDER_SENT_BY_AGENCY\' ' +
        'AND e.metadata->>\'offerId\' = $2 AND e.metadata->>\'targetTutorTelegramId\' = $3::text ' +
        'AND e."createdAt" > now() - interval \'24 hours\') RETURNING id',
        [placement.actorRef, offerId, Number(tutorId)],
      );
      if (inserted.rowCount) notification = { tutorTelegramId: placement.tutorTelegramId, title: placement.title, organizationName: placement.organizationName };
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  if (notification) {
    await sendTelegramMessage(Number(notification.tutorTelegramId), `${notification.organizationName} is following up on your accepted placement for "${notification.title}". Please confirm your side in Branch Tutor so the placement can be completed.`);
  }
  revalidatePath(`/business/offers/${offerId}`);
  revalidatePath('/business');
  revalidatePath('/tutor/applications');
}
export async function updateApplicantStage(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/business');
  const offerId = String(formData.get('offerId') ?? '').trim();
  const tutorId = String(formData.get('tutorId') ?? '').trim();
  const stage = String(formData.get('stage') ?? '');
  const allowed = ['NEW', 'REVIEWING', 'SHORTLISTED', 'ACCEPTED', 'REJECTED'] as const;
  if (!offerId || !/^\d+$/.test(tutorId) || !allowed.includes(stage as typeof allowed[number])) redirect('/business');
  if (!(await canManageOffer(offerId, Number(session.telegramId), 'applicants:manage'))) redirect('/business');

  const status = stage === 'ACCEPTED' ? 'ACCEPTED' : stage === 'REJECTED' ? 'REJECTED' : 'PENDING';
  const client = await pool.connect();
  let updated: { tutorName: string; offerTitle: string; ownerName: string }[] = [];
  try {
    await client.query('BEGIN');
    const result = await client.query<{ tutorName: string; offerTitle: string; ownerName: string }>(
      `UPDATE "OfferApplication" a
       SET "pipelineStage" = $3,
           status = $4,
           "decidedAt" = CASE WHEN $4 IN ('ACCEPTED','REJECTED') THEN now() ELSE NULL END
       FROM "TelegramSubscriber" s, "TutoringOffer" t, "Organization" o
       WHERE s.id = a."subscriberId" AND s."telegramId" = $2 AND a."offerId" = $1
         AND t.id = a."offerId" AND o.id = t."organizationId"
         AND (a.status = 'PENDING' OR $4 = a.status)
         AND a."pipelineStage" IS DISTINCT FROM $3
       RETURNING s."firstName" AS "tutorName", t.title AS "offerTitle", o.name AS "ownerName"`,
      [offerId, Number(tutorId), stage, status],
    );
    updated = result.rows;
    if (updated.length) {
      const recorded = await recordOfferAuditEvent(Number(session.telegramId), offerId, 'APPLICANT_STAGE_UPDATED', { tutorTelegramId: Number(tutorId), stage }, client);
      if (!recorded) throw new Error('Could not record applicant stage audit event');
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  if (!updated.length) redirect(`/business/offers/${offerId}?error=applicant_stage`);

  if (status === 'ACCEPTED' || status === 'REJECTED') {
    await sendTelegramMessage(
      Number(tutorId),
      status === 'ACCEPTED'
        ? `Good news, ${updated[0].ownerName} accepted your application for "${updated[0].offerTitle}". Open Branch Tutor → My applications to review the placement and confirm your side.`
        : `${updated[0].ownerName} has marked your application for "${updated[0].offerTitle}" as not selected. You can continue exploring other tutoring opportunities in Branch Tutor.`,
    ).catch((error) => console.error('Could not notify tutor about application decision:', error));
  } else if (stage === 'SHORTLISTED') {
    await sendTelegramMessage(
      Number(tutorId),
      `${updated[0].ownerName} shortlisted your application for "${updated[0].offerTitle}". Open Branch Tutor → My applications for updates.`,
    ).catch((error) => console.error('Could not notify tutor about application shortlist:', error));
  }
  revalidatePath(`/business/offers/${offerId}`);
  revalidatePath('/business');
}

export async function setOfferStatus(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/business');
  const offerId = String(formData.get('offerId') ?? '').trim();
  const nextStatus = String(formData.get('status') ?? '');
  if (!offerId || !['OPEN', 'CLOSED'].includes(nextStatus)) redirect('/business');
  if (!(await canManageOffer(offerId, Number(session.telegramId), 'offers:edit'))) redirect('/business');

  const { rowCount } = await pool.query(
    `UPDATE "TutoringOffer"
     SET status = $2, "closedAt" = CASE WHEN $2 = 'CLOSED' THEN now() ELSE NULL END
     WHERE id = $1 AND status <> $2`,
    [offerId, nextStatus],
  );
  if (rowCount) {
    await recordOfferAuditEvent(Number(session.telegramId), offerId, nextStatus === 'OPEN' ? 'OFFER_REOPENED' : 'OFFER_CLOSED');
    const { rows: offerRows } = await pool.query<{ title: string; organizationName: string }>(
      `SELECT t.title, o.name AS "organizationName"
       FROM "TutoringOffer" t JOIN "Organization" o ON o.id = t."organizationId"
       WHERE t.id = $1`,
      [offerId],
    );
    if (offerRows[0]) {
      const { rows: applicants } = await pool.query<{ telegramId: string; firstName: string | null }>(
        `SELECT s."telegramId"::text AS "telegramId", s."firstName"
         FROM "OfferApplication" a
         JOIN "TelegramSubscriber" s ON s.id = a."subscriberId"
         WHERE a."offerId" = $1 AND a.status = 'PENDING'
         ORDER BY a."appliedAt" ASC`,
        [offerId],
      );
      const message = nextStatus === 'CLOSED'
        ? `${offerRows[0].organizationName} has closed "${offerRows[0].title}". Your pending application will no longer be considered for this offer. You can continue exploring other opportunities in Branch Tutor.`
        : `${offerRows[0].organizationName} has reopened "${offerRows[0].title}". Your existing application is still on record.`;
      for (const applicant of applicants) {
        await sendTelegramMessage(Number(applicant.telegramId), message);
      }
    }
  }
  revalidatePath('/business');
  revalidatePath(`/business/offers/${offerId}`);
  revalidatePath('/tutor');
  revalidatePath('/tutor/applications');
}

export async function updateOffer(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/business');
  const offerId = String(formData.get('offerId') ?? '').trim();
  if (!offerId || !(await canManageOffer(offerId, Number(session.telegramId), 'offers:edit'))) redirect('/business');

  const title = String(formData.get('title') ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const grades = [...new Set(formData.getAll('grades').map(String).filter((g) => (GRADES as readonly string[]).includes(g)))];
  const parsedSubjects = parseSubjects(String(formData.get('subjects') ?? ''));
  const locationDetail = String(formData.get('locationDetail') ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const sessionsPerWeek = Number(formData.get('sessionsPerWeek'));
  const sessionHours = Number(formData.get('sessionHours'));
  const salaryUnit = String(formData.get('salaryUnit') ?? '');
  const salaryAmountEtb = Number(String(formData.get('salaryAmountEtb') ?? '').replace(/[ ,\s]/g, ''));
  const genderRaw = String(formData.get('preferredTutorGender') ?? '');
  const preferredTutorGender = genderRaw === 'ANY' ? null : genderRaw;
  const requirements = String(formData.get('requirements') ?? '').trim().slice(0, 200) || null;

  if (!title || title.length < 3 || !grades.length || parsedSubjects.error || !parsedSubjects.values.length ||
      locationDetail.length < 2 || ![2,3,4,5].includes(sessionsPerWeek) ||
      !Number.isFinite(sessionHours) || sessionHours < 1 || sessionHours > 8 || Math.round(sessionHours * 4) !== sessionHours * 4 ||
      !['MONTH','HOUR'].includes(salaryUnit) ||
      !Number.isInteger(salaryAmountEtb) ||
      (salaryUnit === 'MONTH' && (salaryAmountEtb < 500 || salaryAmountEtb > 20000)) ||
      (salaryUnit === 'HOUR' && (salaryAmountEtb < 50 || salaryAmountEtb > 5000)) ||
      ![null,'MALE','FEMALE'].includes(preferredTutorGender)) {
    redirect(`/business/offers/${offerId}/edit?error=invalid`);
  }

  const monthlySalaryEtb = salaryUnit === 'MONTH'
    ? salaryAmountEtb
    : Math.round((salaryAmountEtb * sessionHours * sessionsPerWeek * 4.33) / 50) * 50;

  await pool.query(
    `UPDATE "TutoringOffer"
     SET title = $2, "gradeLevel" = $3, "gradeLevels" = $4::text[],
         subject = $5, subjects = $6::text[], "locationDetail" = $7,
         "sessionsPerWeek" = $8, "sessionHours" = $9, "salaryUnit" = $10,
         "salaryAmountEtb" = $11, "monthlySalaryEtb" = $12,
         "preferredTutorGender" = $13, requirements = $14
     WHERE id = $1`,
    [offerId, title, grades[0], grades, parsedSubjects.values[0], parsedSubjects.values,
     locationDetail, sessionsPerWeek, sessionHours, salaryUnit, salaryAmountEtb,
     monthlySalaryEtb, preferredTutorGender, requirements],
  );
  await recordOfferAuditEvent(Number(session.telegramId), offerId, 'OFFER_UPDATED', { title, grades, subjects: parsedSubjects.values, locationDetail, monthlySalaryEtb });
  revalidatePath('/business');
  revalidatePath(`/business/offers/${offerId}`);
  revalidatePath(`/business/offers/${offerId}/edit`);
  revalidatePath('/tutor');
  redirect(`/business/offers/${offerId}?updated=1`);
}

export async function updateExternalApplicantStage(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/business');
  const offerId = String(formData.get('offerId') ?? '').trim();
  const applicantId = String(formData.get('applicantId') ?? '').trim();
  const stage = String(formData.get('stage') ?? '');
  if (!offerId || !applicantId ||
      !['NEW','REVIEWING','SHORTLISTED','ACCEPTED','REJECTED'].includes(stage)) redirect('/business');
  if (!(await canManageOffer(offerId, Number(session.telegramId), 'applicants:manage'))) redirect('/business');

  const client = await pool.connect();
  let rowCount = 0;
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `UPDATE "ExternalTutorApplication" SET "pipelineStage" = $3
       WHERE id = $1 AND "offerId" = $2 AND "pipelineStage" IS DISTINCT FROM $3`,
      [applicantId, offerId, stage],
    );
    rowCount = result.rowCount ?? 0;
    if (rowCount) {
      const recorded = await recordOfferAuditEvent(Number(session.telegramId), offerId, 'EXTERNAL_APPLICANT_STAGE_UPDATED', { externalApplicantId: applicantId, stage }, client);
      if (!recorded) throw new Error('Could not record external applicant stage audit event');
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  revalidatePath(`/business/offers/${offerId}`);
}

export async function saveExternalOwnerNote(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/business');
  const offerId = String(formData.get('offerId') ?? '').trim();
  const applicantId = String(formData.get('applicantId') ?? '').trim();
  const note = String(formData.get('note') ?? '').trim().slice(0, 500) || null;
  if (!offerId || !applicantId || !(await canManageOffer(offerId, Number(session.telegramId), 'applicants:manage'))) redirect('/business');

  const { rowCount } = await pool.query(
    `UPDATE "ExternalTutorApplication" SET "ownerNote" = $3 WHERE id = $1 AND "offerId" = $2`,
    [applicantId, offerId, note],
  );
  if (!rowCount) redirect(`/business/offers/${offerId}?error=external_note`);
  await recordOfferAuditEvent(Number(session.telegramId), offerId, 'EXTERNAL_APPLICANT_NOTE_SAVED', {
    externalApplicantId: applicantId, notePresent: Boolean(note),
  });
  revalidatePath(`/business/offers/${offerId}`);
}

// Move several applicants through the non-final review stages in one operation.
// Final decisions remain individual so a bulk action cannot accidentally accept or reject candidates.
export async function bulkUpdateApplicantStages(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/business');
  const offerId = String(formData.get('offerId') ?? '').trim();
  const stage = String(formData.get('stage') ?? '');
  const allowed = ['NEW', 'REVIEWING', 'SHORTLISTED'];
  const tutorIds = [...new Set(formData.getAll('tutorIds').map(String).filter((id) => /^\d+$/.test(id)))].slice(0, 100);
  const externalIds = [...new Set(formData.getAll('externalApplicantIds').map(String).filter((id) => /^[0-9a-f-]{20,40}$/i.test(id)))].slice(0, 100);
  if (!offerId || !allowed.includes(stage) || (!tutorIds.length && !externalIds.length)) redirect('/business');
  if (!(await canManageOffer(offerId, Number(session.telegramId), 'applicants:manage'))) redirect('/business');

  const client = await pool.connect();
  let registeredTutorIds: string[] = [];
  let externalApplicantIds: string[] = [];
  try {
    await client.query('BEGIN');
    if (tutorIds.length) {
      const result = await client.query<{ telegramId: string }>(
        `UPDATE "OfferApplication" a SET "pipelineStage" = $3
         FROM "TelegramSubscriber" s
         WHERE s.id = a."subscriberId" AND s."telegramId" = ANY($2::bigint[])
           AND a."offerId" = $1 AND a.status = 'PENDING'
           AND a."pipelineStage" IS DISTINCT FROM $3
         RETURNING s."telegramId"::text AS "telegramId"`,
        [offerId, tutorIds.map(Number), stage],
      );
      registeredTutorIds = result.rows.map((row) => row.telegramId);
    }
    if (externalIds.length) {
      const result = await client.query<{ id: string }>(
        `UPDATE "ExternalTutorApplication" SET "pipelineStage" = $3
         WHERE "offerId" = $1 AND id::text = ANY($2::text[])
           AND "pipelineStage" NOT IN ('ACCEPTED', 'REJECTED')
           AND "pipelineStage" IS DISTINCT FROM $3
         RETURNING id::text AS id`,
        [offerId, externalIds, stage],
      );
      externalApplicantIds = result.rows.map((row) => row.id);
    }

    const auditEvents = [
      ...registeredTutorIds.map((tutorTelegramId) => ({
        action: 'APPLICANT_STAGE_UPDATED',
        metadata: { tutorTelegramId: Number(tutorTelegramId), stage, source: 'BULK' },
      })),
      ...externalApplicantIds.map((externalApplicantId) => ({
        action: 'EXTERNAL_APPLICANT_STAGE_UPDATED',
        metadata: { externalApplicantId, stage, source: 'BULK' },
      })),
    ];
    await recordOfferAuditEvents(Number(session.telegramId), offerId, auditEvents, client);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  revalidatePath(`/business/offers/${offerId}`);
  revalidatePath('/business');
}
