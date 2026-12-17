import { connection, NextResponse } from 'next/server';
import { pool } from '@/lib/db';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import { SALARY_VALUES } from '@/lib/tutor-rules';
import { BUDGET_MAX, BUDGET_MIN, SESSION_OPTIONS } from '@/lib/parent-rules';

// Public lists for the mobile sign-up forms. Sefers are returned only for the chosen sub-city.
export async function GET(request: Request) {
  await connection();
  const subCity = new URL(request.url).searchParams.get('subCity') ?? '';
  let sefers: { id: string; name: string }[] = [];
  if (subCity && (SUB_CITIES as readonly string[]).includes(subCity)) {
    const { rows } = await pool.query<{ id: string; name: string }>(
      `SELECT id, name FROM "Sefer" WHERE status = 'APPROVED' AND "subCity" = $1 ORDER BY name`,
      [subCity],
    );
    sefers = rows;
  }
  return NextResponse.json({
    subCities: [...SUB_CITIES],
    grades: [...GRADES],
    salaryValues: [...SALARY_VALUES],
    sessionOptions: [...SESSION_OPTIONS],
    budget: { min: BUDGET_MIN, max: BUDGET_MAX },
    sefers,
  });
}
