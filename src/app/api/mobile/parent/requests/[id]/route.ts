import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import { BUDGET_MAX, BUDGET_MIN, SESSION_OPTIONS } from '@/lib/parent-rules';

export const GET = withApiErrorHandling(async (_request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const { id } = await params;
  const { rows: parents } = await pool.query<{ id: string }>('SELECT id FROM "Parent" WHERE "telegramId" = $1 LIMIT 1', [Number(session.telegramId)]);
  if (!parents[0]) return NextResponse.json({ error: 'not_registered' }, { status: 403 });
  const { rows } = await pool.query(
    `SELECT r.id, r."childId", r."childName", r."gradeLevel", r."subCity", r."locationDetail", r."weakSubjects",
            r."sessionsPerWeek", r."budgetEtb", r."preferredTutorGender", r.notes, r.status,
            (r.status = 'OPEN' AND NOT EXISTS (SELECT 1 FROM "Assignment" a WHERE a."requestId" = r.id)) AS editable
     FROM "ParentRequest" r WHERE r.id = $1 AND r."parentId" = $2`,
    [id, parents[0].id],
  );
  if (!rows[0]) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const { rows: assignments } = await pool.query(
    `SELECT a.id, a.status, o.name AS "agencyName", a."sentAt", a."acceptedAt", a."paidAt", a."placedAt", f.rating, f.category, f.comment
     FROM "Assignment" a JOIN "Organization" o ON o.id = a."organizationId"
     LEFT JOIN "ParentFeedback" f ON f."assignmentId" = a.id AND f."parentId" = $2
     WHERE a."requestId" = $1 ORDER BY a."sentAt" DESC`,
    [id, parents[0].id],
  );
  const { rows: tutorShares } = await pool.query(
    `SELECT ps.id, COALESCE(s."firstName", 'Tutor') AS "tutorName", ps."responseStatus", ps."responseNote",
            ps."createdAt", ps."respondedAt", ps."expiresAt", ps."revokedAt"
     FROM "ParentTutorShare" ps JOIN "TelegramSubscriber" s ON s.id = ps."subscriberId"
     WHERE ps."requestId" = $1 ORDER BY ps."createdAt" DESC LIMIT 30`,
    [id],
  );
  return NextResponse.json({ request: rows[0], options: { grades: GRADES, subCities: SUB_CITIES, sessionsPerWeek: SESSION_OPTIONS, budgetMin: BUDGET_MIN, budgetMax: BUDGET_MAX }, assignments, tutorShares }, { headers: { 'Cache-Control': 'no-store' } });
}, 'mobile-parent-request-detail');

export const PATCH = withApiErrorHandling(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const { id } = await params;
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'invalid' }, { status: 400 });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: parents } = await client.query<{ id: string; auditRef: string }>(
      'SELECT id, "auditRef" FROM "Parent" WHERE "telegramId" = $1 LIMIT 1 FOR UPDATE',
      [Number(session.telegramId)],
    );
    if (!parents[0]) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'not_registered' }, { status: 403 });
    }
    if (body.status === 'OPEN' || body.status === 'CLOSED') {
      const status = body.status;
      const { rows } = await client.query<{ id: string }>(
        `UPDATE "ParentRequest" r SET status = $3 WHERE r.id = $1 AND r."parentId" = $2
         AND r.status = $4 AND NOT EXISTS (SELECT 1 FROM "Assignment" a WHERE a."requestId" = r.id) RETURNING r.id`,
        [id, parents[0].id, status, status === 'CLOSED' ? 'OPEN' : 'CLOSED'],
      );
      if (!rows[0]) {
        await client.query('ROLLBACK');
        return NextResponse.json({ error: 'locked_or_not_found' }, { status: 409 });
      }
      await client.query(
        `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
         VALUES ($1, 'PARENT', $2, 'PARENT_REQUEST', $3)`,
        [parents[0].auditRef, status === 'CLOSED' ? 'REQUEST_CLOSED' : 'REQUEST_REOPENED', id],
      );
      await client.query('COMMIT');
      return NextResponse.json({ ok: true, status });
    }

    const childName = typeof body.childName === 'string' ? body.childName.trim().replace(/\\s+/g, ' ').slice(0, 60) || null : null;
    const gradeLevel = String(body.gradeLevel ?? '');
    const subCity = String(body.subCity ?? '');
    const sessions = Number(body.sessionsPerWeek);
    const budget = body.budgetEtb === '' || body.budgetEtb == null ? null : Number(body.budgetEtb);
    const genderRaw = String(body.preferredTutorGender ?? 'ANY');
    const gender = genderRaw === 'MALE' || genderRaw === 'FEMALE' ? genderRaw : null;
    const location = typeof body.locationDetail === 'string' ? body.locationDetail.trim().replace(/\\s+/g, ' ').slice(0, 200) || null : null;
    const weakSubjects = typeof body.weakSubjects === 'string' ? body.weakSubjects.trim().replace(/\\s+/g, ' ').slice(0, 300) || null : null;
    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) || null : null;
    if (!(GRADES as readonly string[]).includes(gradeLevel) || !(SUB_CITIES as readonly string[]).includes(subCity) ||
        !(SESSION_OPTIONS as readonly number[]).includes(sessions) ||
        (budget !== null && (!Number.isInteger(budget) || budget < BUDGET_MIN || budget > BUDGET_MAX)) ||
        !['ANY','MALE','FEMALE'].includes(genderRaw)) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'invalid' }, { status: 400 });
    }
    const { rows } = await client.query<{ id: string }>(
      `UPDATE "ParentRequest" r SET "childName" = $3, "gradeLevel" = $4, "subCity" = $5,
         "locationDetail" = $6, "weakSubjects" = $7, "sessionsPerWeek" = $8, "budgetEtb" = $9,
         "preferredTutorGender" = $10, notes = $11
       WHERE r.id = $1 AND r."parentId" = $2 AND r.status = 'OPEN'
         AND NOT EXISTS (SELECT 1 FROM "Assignment" a WHERE a."requestId" = r.id) RETURNING r.id`,
      [id, parents[0].id, childName, gradeLevel, subCity, location, weakSubjects, sessions, budget, gender, notes],
    );
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'locked_or_not_found' }, { status: 409 });
    }
    await client.query(
      `UPDATE "ParentChild" c SET name = $3, "updatedAt" = now()
       FROM "ParentRequest" r WHERE r.id = $1 AND r."parentId" = $2
         AND r."childId" = c.id AND c."parentId" = $2 AND $3 IS NOT NULL`,
      [id, parents[0].id, childName],
    );
    await client.query(
      `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
       VALUES ($1, 'PARENT', 'REQUEST_UPDATED', 'PARENT_REQUEST', $2)`,
      [parents[0].auditRef, id],
    );
    await client.query('COMMIT');
    return NextResponse.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally { client.release(); }
}, 'mobile-parent-request-update');
