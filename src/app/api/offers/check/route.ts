import { withApiErrorHandling } from '@/lib/api-handler';
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { getBusinessAccess } from '@/lib/business-access';
import { pool } from '@/lib/db';

// Rule-based check (no AI). Compares the salary with the median of similar offers
// in the same sub-city and unit. Stays silent when there are fewer than 5 comparable offers.
export const POST = withApiErrorHandling(async (req: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!(await getBusinessAccess(Number(session.telegramId)))) return NextResponse.json({ error: 'Only business owners can use this.' }, { status: 403 });

  const body = (await req.json().catch(() => null)) as { subCity?: unknown; salaryUnit?: unknown; salaryAmountEtb?: unknown } | null;
  const subCity = typeof body?.subCity === 'string' ? body.subCity.slice(0, 60) : '';
  const salaryUnit = typeof body?.salaryUnit === 'string' ? body.salaryUnit.slice(0, 20) : '';
  const amount = Number(body?.salaryAmountEtb);
  if (!subCity || !salaryUnit || !Number.isFinite(amount) || amount <= 0) return NextResponse.json({ warnings: [] });

  const { rows } = await pool.query<{ median: number | null; n: number }>(
    `SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY "salaryAmountEtb")::float8 AS median, count(*)::int AS n
     FROM "TutoringOffer"
     WHERE "subCity" = $1 AND "salaryUnit" = $2 AND "salaryAmountEtb" > 0
       AND "postedAt" > now() - interval '180 days'`,
    [subCity, salaryUnit],
  );
  const { median, n } = rows[0] ?? { median: null, n: 0 };
  const warnings: string[] = [];
  if (median && n >= 5) {
    if (amount > median * 2) warnings.push(`This pay is more than double the typical ${salaryUnit.toLowerCase()} pay in ${subCity}. Check the amount.`);
    else if (amount < median * 0.5) warnings.push(`This pay is less than half the typical ${salaryUnit.toLowerCase()} pay in ${subCity}. Tutors may not apply.`);
  }
  return NextResponse.json({ warnings });
}, 'check');
