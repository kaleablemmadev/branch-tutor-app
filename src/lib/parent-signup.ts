import 'server-only';
import { pool } from '@/lib/db';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import { BUDGET_MAX, BUDGET_MIN, SESSION_OPTIONS } from '@/lib/parent-rules';

export type ParentInput = {
  contact: string;
  childName?: string;
  childId?: string;
  grades: string[];
  subCity: string;
  sessionsPerWeek: number;
  budgetEtb: string | number;
  preferredTutorGender?: string;
  locationDetail?: string;
  weakSubjects?: string;
  notes?: string;
};

export type ParentResult = { ok: true } | { ok: false; error: 'contact' | 'grades' | 'area' | 'sessions' | 'budget' | 'child' };

// Shared by the web form and the mobile app. Saves one ParentRequest per child grade, like the bot.
export async function registerParentRequest(telegramId: number, input: ParentInput): Promise<ParentResult> {
  const contact = String(input.contact ?? '').trim().slice(0, 100);
  if (contact.length < 3) return { ok: false, error: 'contact' };

  let childName = String(input.childName ?? '').trim().slice(0, 60) || 'Child';
  const selectedChildId = String(input.childId ?? '').trim() || null;

  const grades = input.grades.map(String).filter((g) => (GRADES as readonly string[]).includes(g));
  if (grades.length === 0) return { ok: false, error: 'grades' };

  const subCity = String(input.subCity ?? '');
  if (!(SUB_CITIES as readonly string[]).includes(subCity)) return { ok: false, error: 'area' };

  const sessions = Number(input.sessionsPerWeek);
  if (!(SESSION_OPTIONS as readonly number[]).includes(sessions)) return { ok: false, error: 'sessions' };

  const budget = Number(String(input.budgetEtb ?? '').replace(/[,\s]/g, ''));
  if (!Number.isInteger(budget) || budget < BUDGET_MIN || budget > BUDGET_MAX) return { ok: false, error: 'budget' };

  const genderRaw = String(input.preferredTutorGender ?? 'ANY');
  const gender = genderRaw === 'MALE' || genderRaw === 'FEMALE' ? genderRaw : null;
  const location = String(input.locationDetail ?? '').trim().slice(0, 200) || null;
  const weakSubjects = String(input.weakSubjects ?? '').trim().slice(0, 300) || null;
  const notes = String(input.notes ?? '').trim().slice(0, 500) || null;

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
    if (childId) {
      const { rows: ownedChildren } = await client.query<{ id: string; name: string }>(
        `SELECT id, name FROM "ParentChild" WHERE id = $1 AND "parentId" = $2`, [childId, parent.id],
      );
      if (!ownedChildren[0]) {
        await client.query('ROLLBACK');
        return { ok: false, error: 'child' };
      }
      childName = ownedChildren[0].name;
    } else {
      const { rows: childRows } = await client.query<{ id: string }>(
        `INSERT INTO "ParentChild" (id, "parentId", name) VALUES (gen_random_uuid()::text, $1, $2) RETURNING id`,
        [parent.id, childName],
      );
      childId = childRows[0].id;
    }
    for (const grade of grades) {
      const { rows } = await client.query<{ id: string }>(
        `INSERT INTO "ParentRequest"
         (id, "parentId", "createdBy", "childId", "childName", "gradeLevel", "subCity", "locationDetail",
          "weakSubjects", "sessionsPerWeek", "budgetEtb", "preferredTutorGender", notes, status, "createdAt")
         VALUES (gen_random_uuid()::text, $1, 'PARENT', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'OPEN', now())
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
  return { ok: true };
}
