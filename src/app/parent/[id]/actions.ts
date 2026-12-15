'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { sendTelegramMessage } from '@/lib/telegram';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import { BUDGET_MAX, BUDGET_MIN, SESSION_OPTIONS } from '@/lib/parent-rules';

async function getParent(telegramId: number) {
  const { rows } = await pool.query<{ id: string; auditRef: string }>(
    `SELECT id, "auditRef" FROM "Parent" WHERE "telegramId" = $1`,
    [telegramId],
  );
  return rows[0] ?? null;
}

export async function updateParentRequest(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/parent');
  const parent = await getParent(Number(session.telegramId));
  if (!parent) redirect('/register/parent');

  const requestId = String(formData.get('requestId') ?? '').trim();
  const childName = String(formData.get('childName') ?? '').trim().slice(0, 60) || null;
  const gradeLevel = String(formData.get('gradeLevel') ?? '');
  const subCity = String(formData.get('subCity') ?? '');
  const sessions = Number(formData.get('sessionsPerWeek'));
  const budgetRaw = String(formData.get('budgetEtb') ?? '').replace(/[,\s]/g, '');
  const budget = budgetRaw ? Number(budgetRaw) : null;
  const genderRaw = String(formData.get('preferredTutorGender') ?? 'ANY');
  const gender = genderRaw === 'MALE' || genderRaw === 'FEMALE' ? genderRaw : null;
  const location = String(formData.get('locationDetail') ?? '').trim().slice(0, 200) || null;
  const weakSubjects = String(formData.get('weakSubjects') ?? '').trim().slice(0, 300) || null;
  const notes = String(formData.get('notes') ?? '').trim().slice(0, 500) || null;

  if (!requestId || !(GRADES as readonly string[]).includes(gradeLevel) ||
      !(SUB_CITIES as readonly string[]).includes(subCity) ||
      !(SESSION_OPTIONS as readonly number[]).includes(sessions) ||
      (budget !== null && (!Number.isInteger(budget) || budget < BUDGET_MIN || budget > BUDGET_MAX)) ||
      !['ANY','MALE','FEMALE'].includes(genderRaw)) redirect(`/parent/${requestId}?error=invalid`);

  const { rowCount } = await pool.query(
    `UPDATE "ParentRequest" r
     SET "childName" = $3, "gradeLevel" = $4, "subCity" = $5, "locationDetail" = $6,
         "weakSubjects" = $7, "sessionsPerWeek" = $8, "budgetEtb" = $9,
         "preferredTutorGender" = $10, notes = $11
     WHERE r.id = $1 AND r."parentId" = $2 AND r.status = 'OPEN'
       AND NOT EXISTS (SELECT 1 FROM "Assignment" a WHERE a."requestId" = r.id)`,
    [requestId, parent.id, childName, gradeLevel, subCity, location, weakSubjects, sessions, budget, gender, notes],
  );
  if (!rowCount) redirect(`/parent/${requestId}?error=locked`);

  await pool.query(
    `UPDATE "ParentChild" c SET name = $3, "updatedAt" = now()
     FROM "ParentRequest" r
     WHERE r.id = $1 AND r."parentId" = $2 AND r."childId" = c.id AND c."parentId" = $2`,
    [requestId, parent.id, childName || 'Child'],
  );

  await pool.query(
    `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
     VALUES ($1, 'PARENT', 'REQUEST_UPDATED', 'PARENT_REQUEST', $2)`,
    [parent.auditRef, requestId],
  );
  revalidatePath('/parent');
  revalidatePath(`/parent/${requestId}`);
  redirect(`/parent/${requestId}?updated=1`);
}

export async function closeParentRequest(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/parent');
  const parent = await getParent(Number(session.telegramId));
  if (!parent) redirect('/register/parent');
  const requestId = String(formData.get('requestId') ?? '').trim();
  if (!requestId) redirect('/parent');

  const { rows } = await pool.query(
    `UPDATE "ParentRequest" r SET status = 'CLOSED'
     WHERE r.id = $1 AND r."parentId" = $2 AND r.status = 'OPEN'
       AND NOT EXISTS (SELECT 1 FROM "Assignment" a WHERE a."requestId" = r.id)
     RETURNING r.id`,
    [requestId, parent.id],
  );
  if (!rows.length) redirect(`/parent/${requestId}?error=close`);

  await pool.query(
    `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
     VALUES ($1, 'PARENT', 'REQUEST_CLOSED', 'PARENT_REQUEST', $2)`,
    [parent.auditRef, requestId],
  );
  revalidatePath('/parent');
  revalidatePath(`/parent/${requestId}`);
  redirect('/parent?closed=1');
}

export async function reopenParentRequest(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/parent');
  const parent = await getParent(Number(session.telegramId));
  if (!parent) redirect('/register/parent');
  const requestId = String(formData.get('requestId') ?? '').trim();
  if (!requestId) redirect('/parent');
  const { rowCount } = await pool.query(
    `UPDATE "ParentRequest" r SET status = 'OPEN'
     WHERE r.id = $1 AND r."parentId" = $2 AND r.status = 'CLOSED'
       AND NOT EXISTS (SELECT 1 FROM "Assignment" a WHERE a."requestId" = r.id)
     RETURNING r.id`,
    [requestId, parent.id],
  );
  if (!rowCount) redirect(`/parent/${requestId}?error=reopen`);
  await pool.query(
    `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
     VALUES ($1, 'PARENT', 'REQUEST_REOPENED', 'PARENT_REQUEST', $2)`,
    [parent.auditRef, requestId],
  );
  revalidatePath('/parent');
  revalidatePath(`/parent/${requestId}`);
  redirect(`/parent/${requestId}?reopened=1`);
}

export async function createRequestFromPrevious(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/parent');
  const parent = await getParent(Number(session.telegramId));
  if (!parent) redirect('/register/parent');
  const requestId = String(formData.get('requestId') ?? '').trim();
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO "ParentRequest"
      (id, "parentId", "createdBy", "childId", "childName", "gradeLevel", "subCity", "locationDetail",
       "weakSubjects", "sessionsPerWeek", "budgetEtb", "preferredTutorGender", notes, status, "createdAt")
     SELECT gen_random_uuid()::text, r."parentId", 'PARENT', r."childId", r."childName", r."gradeLevel", r."subCity",
            r."locationDetail", r."weakSubjects", r."sessionsPerWeek", r."budgetEtb",
            r."preferredTutorGender", r.notes, 'OPEN', now()
     FROM "ParentRequest" r
     WHERE r.id = $1 AND r."parentId" = $2
     RETURNING id`,
    [requestId, parent.id],
  );
  if (!rows[0]) redirect('/parent');
  await pool.query(
    `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
     VALUES ($1, 'PARENT', 'REQUEST_CREATED_FROM_PREVIOUS', 'PARENT_REQUEST', $2)`,
    [parent.auditRef, rows[0].id],
  );
  revalidatePath('/parent');
  redirect(`/parent/${rows[0].id}`);
}

export async function createReplacementRequest(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/parent');
  const parent = await getParent(Number(session.telegramId));
  if (!parent) redirect('/register/parent');
  const requestId = String(formData.get('requestId') ?? '').trim();
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO "ParentRequest"
      (id, "parentId", "createdBy", "childId", "childName", "gradeLevel", "subCity", "locationDetail",
       "weakSubjects", "sessionsPerWeek", "budgetEtb", "preferredTutorGender", notes,
       status, "createdAt", "replacementOfRequestId")
     SELECT gen_random_uuid()::text, r."parentId", 'PARENT', r."childId", r."childName", r."gradeLevel", r."subCity",
            r."locationDetail", r."weakSubjects", r."sessionsPerWeek", r."budgetEtb",
            r."preferredTutorGender", r.notes, 'OPEN', now(), r.id
     FROM "ParentRequest" r
     WHERE r.id = $1 AND r."parentId" = $2
       AND EXISTS (SELECT 1 FROM "Assignment" a WHERE a."requestId" = r.id AND a.status = 'PLACED')
       AND NOT EXISTS (SELECT 1 FROM "ParentRequest" replacement WHERE replacement."replacementOfRequestId" = r.id AND replacement.status IN ('OPEN','ASSIGNED'))
     RETURNING id`,
    [requestId, parent.id],
  );
  if (!rows[0]) redirect(`/parent/${requestId}?error=replacement`);
  await pool.query(
    `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
     VALUES ($1, 'PARENT', 'REPLACEMENT_REQUEST_CREATED', 'PARENT_REQUEST', $2)`,
    [parent.auditRef, rows[0].id],
  );
  revalidatePath('/parent');
  redirect(`/parent/${rows[0].id}`);
}

export async function submitParentFeedback(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/parent');
  const parent = await getParent(Number(session.telegramId));
  if (!parent) redirect('/register/parent');
  const requestId = String(formData.get('requestId') ?? '').trim();
  const assignmentId = String(formData.get('assignmentId') ?? '').trim();
  const rating = Number(formData.get('rating'));
  const category = String(formData.get('category') ?? '');
  const comment = String(formData.get('comment') ?? '').trim().slice(0, 1000) || null;
  if (!requestId || !assignmentId || !Number.isInteger(rating) || rating < 1 || rating > 5 ||
      !['TUTOR_QUALITY','AGENCY_COMMUNICATION','SCHEDULING','OTHER'].includes(category)) {
    redirect(`/parent/${requestId}?error=feedback`);
  }

  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO "ParentFeedback" ("parentId", "requestId", "assignmentId", rating, category, comment)
     SELECT $1, $2, a.id, $4, $5, $6
     FROM "Assignment" a
     JOIN "ParentRequest" r ON r.id = a."requestId"
     WHERE a.id = $3 AND a."requestId" = $2 AND a.status = 'PLACED' AND r."parentId" = $1
     ON CONFLICT ("parentId", "assignmentId")
     DO UPDATE SET rating = EXCLUDED.rating, category = EXCLUDED.category,
                   comment = EXCLUDED.comment, "createdAt" = now()
     RETURNING id`,
    [parent.id, requestId, assignmentId, rating, category, comment],
  );
  if (!rows[0]) redirect(`/parent/${requestId}?error=feedback_locked`);
  await pool.query(
    `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
     VALUES ($1, 'PARENT', 'PLACEMENT_FEEDBACK_SUBMITTED', 'PARENT_REQUEST', $2)`,
    [parent.auditRef, requestId],
  );
  const { rows: recipients } = await pool.query<{
    ownerTelegramId: string; organizationName: string; gradeLevel: string; subCity: string;
  }>(
    `SELECT o."telegramUserId"::text AS "ownerTelegramId", o.name AS "organizationName",
            r."gradeLevel", r."subCity"
     FROM "Assignment" a
     JOIN "Organization" o ON o.id = a."organizationId"
     JOIN "ParentRequest" r ON r.id = a."requestId"
     WHERE a.id = $1 AND a."requestId" = $2`,
    [assignmentId, requestId],
  );
  if (recipients[0]?.ownerTelegramId) {
    const categoryLabel = category.toLowerCase().replaceAll('_', ' ');
    const commentLine = comment ? `\nParent comment: ${comment}` : '';
    await sendTelegramMessage(
      Number(recipients[0].ownerTelegramId),
      `New parent feedback for ${recipients[0].gradeLevel} tutoring in ${recipients[0].subCity}: ${rating}/5 for ${categoryLabel}.${commentLine}\nOpen your Branch Tutor workspace to review the feedback.`,
    ).catch((error) => console.error('Could not notify business about parent feedback:', error));
  }
  revalidatePath(`/parent/${requestId}`);
  revalidatePath('/business/parent-requests');
  redirect(`/parent/${requestId}?feedback=1`);
}
