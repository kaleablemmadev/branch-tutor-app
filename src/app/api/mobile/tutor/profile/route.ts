import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';
import { getTutorProfile } from '@/lib/tutors';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import { parseSubjects, SALARY_VALUES } from '@/lib/tutor-rules';

export const GET = withApiErrorHandling(async () => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const profile = await getTutorProfile(Number(session.telegramId));
  if (!profile) return NextResponse.json({ error: 'not_registered' }, { status: 403 });
  return NextResponse.json({ profile, options: { subCities: SUB_CITIES, grades: GRADES, salaries: SALARY_VALUES } }, { headers: { 'Cache-Control': 'no-store' } });
}, 'mobile-tutor-profile');

export const PATCH = withApiErrorHandling(async (request: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const body = await request.json().catch(() => null) as {
    subCity?: unknown; grades?: unknown; subjects?: unknown; gender?: unknown; phoneNumber?: unknown; minSalaryEtb?: unknown;
  } | null;
  if (!body || typeof body.subCity !== 'string' || !(SUB_CITIES as readonly string[]).includes(body.subCity)) {
    return NextResponse.json({ error: 'area' }, { status: 400 });
  }
  if (!Array.isArray(body.grades) || body.grades.length < 1 || body.grades.length > GRADES.length ||
      body.grades.some((grade) => typeof grade !== 'string' || !(GRADES as readonly string[]).includes(grade))) {
    return NextResponse.json({ error: 'grades' }, { status: 400 });
  }
  const grades = [...new Set(body.grades as string[])];
  const parsedSubjects = parseSubjects(typeof body.subjects === 'string' ? body.subjects : '');
  if (parsedSubjects.error) return NextResponse.json({ error: 'subjects' }, { status: 400 });
  const gender = body.gender === '' || body.gender === null ? null : body.gender;
  if (gender !== null && gender !== 'MALE' && gender !== 'FEMALE') return NextResponse.json({ error: 'gender' }, { status: 400 });
  const phone = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim().replace(/\s+/g, '') : '';
  if (phone && !/^\+?[0-9]{9,15}$/.test(phone)) return NextResponse.json({ error: 'phone' }, { status: 400 });
  const salary = body.minSalaryEtb === null || body.minSalaryEtb === '' ? null : Number(body.minSalaryEtb);
  if (salary !== null && !SALARY_VALUES.includes(salary)) return NextResponse.json({ error: 'salary' }, { status: 400 });

  const result = await pool.query(
    \`UPDATE "TelegramSubscriber"
     SET "subCity" = $2, grades = $3::text[], subjects = $4::text[], gender = $5,
         "phoneNumber" = $6, "minSalaryEtb" = $7
     WHERE "telegramId" = $1 AND "subCity" IS NOT NULL RETURNING id\`,
    [Number(session.telegramId), body.subCity, grades, parsedSubjects.values, gender, phone || null, salary],
  );
  if (!result.rowCount) return NextResponse.json({ error: 'not_registered' }, { status: 403 });
  return NextResponse.json({ ok: true });
}, 'mobile-tutor-profile-update');
