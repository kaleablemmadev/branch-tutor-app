'use server';

import { redirect } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import { BUDGET_MAX, BUDGET_MIN, SESSION_OPTIONS } from '@/lib/parent-rules';

// Saves a parent request the same way the bot does: one ParentRequest per child grade.
export async function saveParentRequest(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/register/parent');
  const telegramId = Number(session.telegramId);

  const contact = String(formData.get('contact') ?? '').trim().slice(0, 100);
  const selectedChildId = String(formData.get('childId') ?? '').trim() || null;
  const childNameInput = String(formData.get('childName') ?? '').trim().slice(0, 60);
  if (contact.length < 3) redirect('/register/parent?error=contact');
  if (!selectedChildId && !childNameInput) redirect('/register/parent?error=child');

  const grades = formData.getAll('grades').map(String).filter((g) => (GRADES as readonly string[]).includes(g));
  if (grades.length === 0) redirect('/register/parent?error=grades');

  const subCity = String(formData.get('subCity') ?? '');
  if (!(SUB_CITIES as readonly string[]).includes(subCity)) redirect('/register/parent?error=area');

  const sessions = Number(formData.get('sessionsPerWeek'));
  if (!(SESSION_OPTIONS as readonly number[]).includes(sessions)) redirect('/register/parent?error=sessions');

  const budget = Number(String(formData.get('budgetEtb') ?? '').replace(/[,\s]/g, ''));
  if (!Number.isInteger(budget) || budget < BUDGET_MIN || budget > BUDGET_MAX) redirect('/register/parent?error=budget');

  const genderRaw = String(formData.get('preferredTutorGender') ?? 'ANY');
  const gender = genderRaw === 'MALE' || genderRaw === 'FEMALE' ? genderRaw : null;
  const location = String(formData.get('locationDetail') ?? '').trim().slice(0, 200) || null;
  const weakSubjects = String(formData.get('weakSubjects') ?? '').trim().slice(0, 300) || null;
  const notes = String(formData.get('notes') ?? '').trim().slice(0, 500) || null;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: parentRows } = await client.query<{ id: string; auditRef: string }>(
      `INSERT INTO "Parent" (id, "telegramId", "telegramUsername", "contactHandle")
       VALUES (gen_random_uuid()::text, $1, NULL, $2)
       ON CONFLICT ("telegramId") DO UPDATE SET "contactHandle" = EXCLUDED."contactHandle"
       RETURNING id, "auditRef"`,
      [telegramId, contact],
    );
    const parent = parentRows[0];
    let childId = selectedChildId;
    let childName = childNameInput || null;
    if (childId) {
      const { rows: childRows } = await client.query<{ id: string; name: string }>(
        `SELECT id, name FROM "ParentChild" WHERE id = $1 AND "parentId" = $2`,
        [childId, parent.id],
      );
      if (!childRows[0]) redirect('/register/parent?error=child');
      childName = childRows[0].name;
    } else {
      const { rows: childRows } = await client.query<{ id: string; name: string }>(
        `INSERT INTO "ParentChild" (id, "parentId", name)
         VALUES (gen_random_uuid()::text, $1, $2)
         RETURNING id, name`,
        [parent.id, childName],
      );
      childId = childRows[0].id;
      childName = childRows[0].name;
      await client.query(
        `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
         VALUES ($1, 'PARENT', 'CHILD_PROFILE_CREATED', 'PARENT_CHILD', $2)`,
        [parent.auditRef, childId],
      );
    }
    for (const grade of grades) {
      const { rows } = await client.query<{ id: string }>(
        `INSERT INTO "ParentRequest"
         (id, "parentId", "childId", "createdBy", "childName", "gradeLevel", "subCity", "locationDetail",
          "weakSubjects", "sessionsPerWeek", "budgetEtb", "preferredTutorGender", notes, status, "createdAt")
         VALUES (gen_random_uuid()::text, $1, $2, 'PARENT', $3, $4, $5, $6, $7, $8, $9, $10, $11, 'OPEN', now())
         RETURNING id`,
        [parent.id, childId, childName, grade, subCity, location, weakSubjects, sessions, budget, gender, notes],
      );
      await client.query(
        `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
         VALUES ($1, 'PARENT', 'REQUEST_CREATED', 'PARENT_REQUEST', $2)`,
        [parent.auditRef, rows[0].id],
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }

  redirect('/register/parent/done');
}
