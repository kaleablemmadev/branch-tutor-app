import { withApiErrorHandling } from '@/lib/api-handler';
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';
import { hasBusinessPermissionForOffer } from '@/lib/business-access';
import { GRADES } from '@/lib/curriculum';
import { parseSubjects } from '@/lib/tutor-rules';
import { recordOfferAuditEvent } from '@/lib/business-audit';

export const GET = withApiErrorHandling(async (_request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const { id } = await params;
  if (!(await hasBusinessPermissionForOffer(id, session.telegramId, 'offers:edit'))) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  const { rows } = await pool.query(
    `SELECT t.id, t.title, t."gradeLevels", t.subjects,
            COALESCE(t."locationDetail", '') AS "locationDetail",
            t."sessionsPerWeek", COALESCE(t."sessionHours", 2)::float8 AS "sessionHours",
            t."salaryUnit", COALESCE(t."salaryAmountEtb", t."monthlySalaryEtb") AS "salaryAmountEtb",
            t."preferredTutorGender", t.requirements
     FROM "TutoringOffer" t WHERE t.id = $1 LIMIT 1`,
    [id],
  );
  if (!rows[0]) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json({ offer: rows[0], grades: GRADES }, { headers: { 'Cache-Control': 'no-store' } });
}, 'mobile-business-offer-edit-load');

export const PATCH = withApiErrorHandling(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const { id } = await params;
  if (!(await hasBusinessPermissionForOffer(id, session.telegramId, 'offers:edit'))) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  const body = await request.json().catch(() => null) as {
    title?: unknown; grades?: unknown; subjects?: unknown; locationDetail?: unknown;
    sessionsPerWeek?: unknown; sessionHours?: unknown; salaryUnit?: unknown;
    salaryAmountEtb?: unknown; preferredTutorGender?: unknown; requirements?: unknown;
  } | null;
  if (!body) return NextResponse.json({ error: 'invalid' }, { status: 400 });
  const title = typeof body.title === 'string' ? body.title.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
  const grades = Array.isArray(body.grades)
    ? [...new Set(body.grades.filter((g): g is string => typeof g === 'string' && (GRADES as readonly string[]).includes(g)))]
    : [];
  const parsedSubjects = parseSubjects(typeof body.subjects === 'string' ? body.subjects : '');
  const locationDetail = typeof body.locationDetail === 'string' ? body.locationDetail.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
  const sessionsPerWeek = Number(body.sessionsPerWeek);
  const sessionHours = Number(body.sessionHours);
  const salaryUnit = body.salaryUnit;
  const salaryAmountEtb = Number(body.salaryAmountEtb);
  const gender = body.preferredTutorGender;
  const preferredTutorGender = gender === 'ANY' ? null : gender;
  const requirements = typeof body.requirements === 'string' ? body.requirements.trim().slice(0, 200) || null : null;
  if (title.length < 3 || !grades.length || parsedSubjects.error || !parsedSubjects.values.length ||
      locationDetail.length < 2 || ![2,3,4,5].includes(sessionsPerWeek) ||
      !Number.isFinite(sessionHours) || sessionHours < 1 || sessionHours > 8 || Math.round(sessionHours * 4) !== sessionHours * 4 ||
      !['MONTH','HOUR'].includes(String(salaryUnit)) || !Number.isInteger(salaryAmountEtb) ||
      (salaryUnit === 'MONTH' && (salaryAmountEtb < 500 || salaryAmountEtb > 20000)) ||
      (salaryUnit === 'HOUR' && (salaryAmountEtb < 50 || salaryAmountEtb > 5000)) ||
      ![null,'MALE','FEMALE'].includes(preferredTutorGender as null | string)) {
    return NextResponse.json({ error: 'invalid' }, { status: 400 });
  }
  const monthlySalaryEtb = salaryUnit === 'MONTH'
    ? salaryAmountEtb
    : Math.round((salaryAmountEtb * sessionHours * sessionsPerWeek * 4.33) / 50) * 50;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `UPDATE "TutoringOffer"
       SET title = $2, "gradeLevel" = $3, "gradeLevels" = $4::text[],
           subject = $5, subjects = $6::text[], "locationDetail" = $7,
           "sessionsPerWeek" = $8, "sessionHours" = $9, "salaryUnit" = $10,
           "salaryAmountEtb" = $11, "monthlySalaryEtb" = $12,
           "preferredTutorGender" = $13, requirements = $14
       WHERE id = $1 RETURNING id`,
      [id, title, grades[0], grades, parsedSubjects.values[0], parsedSubjects.values,
        locationDetail, sessionsPerWeek, sessionHours, salaryUnit, salaryAmountEtb,
        monthlySalaryEtb, preferredTutorGender, requirements],
    );
    if (!result.rowCount) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'not_found' }, { status: 404 });
    }
    const recorded = await recordOfferAuditEvent(Number(session.telegramId), id, 'OFFER_UPDATED', {
      title, grades, subjects: parsedSubjects.values, locationDetail, monthlySalaryEtb,
    }, client);
    if (!recorded) throw new Error('Could not record offer update audit event.');
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
}, 'mobile-business-offer-edit');
