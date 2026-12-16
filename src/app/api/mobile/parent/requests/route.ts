import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import { BUDGET_MAX, BUDGET_MIN, SESSION_OPTIONS } from '@/lib/parent-rules';

export const POST = withApiErrorHandling(async (request: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const body = await request.json().catch(() => null) as {
    childId?: unknown; childName?: unknown; grades?: unknown; subCity?: unknown; locationDetail?: unknown;
    weakSubjects?: unknown; sessionsPerWeek?: unknown; budgetEtb?: unknown; preferredTutorGender?: unknown; notes?: unknown;
  } | null;
  if (!body || !Array.isArray(body.grades) || body.grades.length < 1 || body.grades.length > GRADES.length ||
      body.grades.some((grade) => typeof grade !== 'string' || !(GRADES as readonly string[]).includes(grade)) ||
      typeof body.subCity !== 'string' || !(SUB_CITIES as readonly string[]).includes(body.subCity) ||
      !SESSION_OPTIONS.includes(Number(body.sessionsPerWeek) as typeof SESSION_OPTIONS[number])) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  const budget = Number(body.budgetEtb);
  if (!Number.isInteger(budget) || budget < BUDGET_MIN || budget > BUDGET_MAX) {
    return NextResponse.json({ error: 'budget' }, { status: 400 });
  }
  const gender = body.preferredTutorGender ?? 'ANY';
  if (gender !== 'ANY' && gender !== 'MALE' && gender !== 'FEMALE') return NextResponse.json({ error: 'gender' }, { status: 400 });
  const childNameInput = typeof body.childName === 'string' ? body.childName.trim().replace(/\s+/g, ' ').slice(0, 60) : '';
  const childId = typeof body.childId === 'string' ? body.childId.trim() : '';
  const client = await pool.connect();
  const requestIds: string[] = [];
  try {
    await client.query('BEGIN');
    const { rows: parents } = await client.query<{ id: string; auditRef: string; contactHandle: string | null }>(
      'SELECT id, "auditRef", "contactHandle" FROM "Parent" WHERE "telegramId" = $1 LIMIT 1',
      [Number(session.telegramId)],
    );
    const parent = parents[0];
    if (!parent) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'not_registered' }, { status: 403 });
    }
    if (!parent.contactHandle || parent.contactHandle.trim().length < 3) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'contact_required' }, { status: 400 });
    }
    let selectedChildId = childId;
    let selectedChildName = childNameInput || 'Child';
    if (selectedChildId) {
      const { rows } = await client.query<{ id: string; name: string }>(
        'SELECT id, name FROM "ParentChild" WHERE id = $1 AND "parentId" = $2',
        [selectedChildId, parent.id],
      );
      if (!rows[0]) {
        await client.query('ROLLBACK');
        return NextResponse.json({ error: 'child_not_found' }, { status: 404 });
      }
      selectedChildName = rows[0].name;
    } else {
      const { rows } = await client.query<{ id: string }>(
        'INSERT INTO "ParentChild" (id, "parentId", name) VALUES (gen_random_uuid()::text, $1, $2) RETURNING id',
        [parent.id, selectedChildName],
      );
      selectedChildId = rows[0].id;
    }
    for (const grade of [...new Set(body.grades as string[])]) {
      const { rows } = await client.query<{ id: string }>(
        \`INSERT INTO "ParentRequest"
         (id, "parentId", "createdBy", "childId", "childName", "gradeLevel", "subCity", "locationDetail",
          "weakSubjects", "sessionsPerWeek", "budgetEtb", "preferredTutorGender", notes, status, "createdAt")
         VALUES (gen_random_uuid()::text, $1, 'PARENT', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'OPEN', now())
         RETURNING id\`,
        [parent.id, selectedChildId, selectedChildName, grade, body.subCity,
          typeof body.locationDetail === 'string' ? body.locationDetail.trim().slice(0, 200) || null : null,
          typeof body.weakSubjects === 'string' ? body.weakSubjects.trim().slice(0, 300) || null : null,
          Number(body.sessionsPerWeek), budget, gender,
          typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) || null : null],
      );
      requestIds.push(rows[0].id);
      await client.query(
        \`INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
         VALUES ($1, 'PARENT', 'REQUEST_CREATED', 'PARENT_REQUEST', $2)\`,
        [parent.auditRef, rows[0].id],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  return NextResponse.json({ ok: true, requestIds }, { status: 201 });
}, 'mobile-parent-request-create');
