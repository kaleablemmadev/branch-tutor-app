import { withApiErrorHandling } from '@/lib/api-handler';
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { getBusinessAccess, type BusinessAccess } from '@/lib/business-access';
import { pool } from '@/lib/db';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import { getApprovedSefers } from '@/lib/sefers';
import { parseSubjects } from '@/lib/tutor-rules';

const SESSION_OPTIONS = [2, 3, 4, 5] as const;

async function requireOfferCreator(): Promise<
  | { ok: false; response: NextResponse }
  | { ok: true; session: { telegramId: string }; access: BusinessAccess }
> {
  const session = await getSession();
  if (!session) return { ok: false, response: NextResponse.json({ error: 'signin' }, { status: 401 }) };
  const access = await getBusinessAccess(session.telegramId);
  if (!access || !access.permissions.includes('offers:create') || !['ACTIVE', 'TRIAL'].includes(access.status)) {
    return { ok: false, response: NextResponse.json({ error: 'not_allowed' }, { status: 403 }) };
  }
  return { ok: true, session, access };
}

export const GET = withApiErrorHandling(async () => {
  const auth = await requireOfferCreator();
  if (!auth.ok) return auth.response;
  return NextResponse.json({
    options: {
      grades: GRADES,
      subCities: SUB_CITIES,
      sessionsPerWeek: SESSION_OPTIONS,
      salary: { MONTH: { min: 500, max: 20000 }, HOUR: { min: 50, max: 5000 } },
      sefers: await getApprovedSefers(),
    },
    organization: { name: auth.access.name, status: auth.access.status },
  }, { headers: { 'Cache-Control': 'no-store' } });
}, 'mobile-business-offer-options');

export const POST = withApiErrorHandling(async (request: Request) => {
  const auth = await requireOfferCreator();
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null) as {
    grades?: unknown; subjects?: unknown; subCity?: unknown; seferId?: unknown;
    locationDetail?: unknown; sessionsPerWeek?: unknown; salaryUnit?: unknown;
    salaryAmountEtb?: unknown; sessionHours?: unknown; preferredTutorGender?: unknown;
    requirements?: unknown; confirmSimilar?: unknown;
  } | null;
  if (!body) return NextResponse.json({ error: 'invalid_body' }, { status: 400 });

  const grades = Array.isArray(body.grades)
    ? [...new Set(body.grades.filter((g): g is string => typeof g === 'string' && (GRADES as readonly string[]).includes(g)))]
    : [];
  if (!grades.length || grades.length !== (Array.isArray(body.grades) ? new Set(body.grades).size : 0)) {
    return NextResponse.json({ error: 'grades' }, { status: 400 });
  }
  const parsedSubjects = parseSubjects(typeof body.subjects === 'string' ? body.subjects : '');
  if (parsedSubjects.error || parsedSubjects.values.length === 0) return NextResponse.json({ error: 'subjects' }, { status: 400 });
  const subCity = typeof body.subCity === 'string' ? body.subCity : '';
  if (!(SUB_CITIES as readonly string[]).includes(subCity)) return NextResponse.json({ error: 'area' }, { status: 400 });
  const locationName = typeof body.locationDetail === 'string' ? body.locationDetail.replace(/\s+/g, ' ').trim().slice(0, 40) : '';
  if (locationName.length < 2) return NextResponse.json({ error: 'location' }, { status: 400 });
  const sessionsPerWeek = Number(body.sessionsPerWeek);
  if (!(SESSION_OPTIONS as readonly number[]).includes(sessionsPerWeek)) return NextResponse.json({ error: 'sessions' }, { status: 400 });
  const salaryUnit = body.salaryUnit;
  if (salaryUnit !== 'MONTH' && salaryUnit !== 'HOUR') return NextResponse.json({ error: 'salary' }, { status: 400 });
  const salaryAmountEtb = Number(body.salaryAmountEtb);
  const [minSalary, maxSalary] = salaryUnit === 'HOUR' ? [50, 5000] : [500, 20000];
  if (!Number.isInteger(salaryAmountEtb) || salaryAmountEtb < minSalary || salaryAmountEtb > maxSalary) {
    return NextResponse.json({ error: 'salary' }, { status: 400 });
  }
  const sessionHours = Number(body.sessionHours);
  if (!Number.isFinite(sessionHours) || sessionHours < 1 || sessionHours > 8 || Math.round(sessionHours * 4) !== sessionHours * 4) {
    return NextResponse.json({ error: 'hours' }, { status: 400 });
  }
  const preferredTutorGender = body.preferredTutorGender;
  if (preferredTutorGender !== 'ANY' && preferredTutorGender !== 'MALE' && preferredTutorGender !== 'FEMALE') {
    return NextResponse.json({ error: 'gender' }, { status: 400 });
  }
  const requirements = typeof body.requirements === 'string' ? body.requirements.trim().slice(0, 200) || null : null;
  const seferRaw = typeof body.seferId === 'string' ? body.seferId : '';
  const seferId = seferRaw
    ? (await getApprovedSefers()).find((s) => s.id === seferRaw && s.subCity === subCity)?.id ?? null
    : null;
  if (seferRaw && !seferId) return NextResponse.json({ error: 'sefer' }, { status: 400 });

  const { rows: similarOffers } = await pool.query<{ id: string; title: string; locationDetail: string | null; monthlySalaryEtb: number | null }>(
    `SELECT id, title, "locationDetail", "monthlySalaryEtb" FROM "TutoringOffer"
     WHERE "organizationId" = $1 AND status = 'OPEN' AND "subCity" = $2
       AND lower(COALESCE("locationDetail", '')) = lower($3)
       AND "gradeLevels" && $4::text[] AND subjects && $5::text[]
     ORDER BY "postedAt" DESC LIMIT 5`,
    [auth.access.organizationId, subCity, locationName, grades, parsedSubjects.values],
  );
  if (similarOffers.length && body.confirmSimilar !== true) {
    return NextResponse.json({ error: 'similar', similarOffers }, { status: 409 });
  }

  const monthlySalaryEtb = salaryUnit === 'MONTH'
    ? salaryAmountEtb
    : Math.round((salaryAmountEtb * sessionHours * sessionsPerWeek * 4.33) / 50) * 50;
  const gradesText = GRADES.every((g) => grades.includes(g)) ? 'All Grades' : grades.join(', ');
  const title = `Tutor (${gradesText})`;
  const telegramId = Number(auth.session.telegramId);
  const client = await pool.connect();
  let locationPending = false;
  let offerId = '';
  try {
    await client.query('BEGIN');
    const { rows: organizations } = await client.query<{ status: string }>(
      'SELECT status FROM "Organization" WHERE id = $1 FOR UPDATE',
      [auth.access.organizationId],
    );
    const currentStatus = organizations[0]?.status;
    if (currentStatus !== 'ACTIVE' && currentStatus !== 'TRIAL') {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'not_allowed' }, { status: 403 });
    }
    if (currentStatus === 'TRIAL') {
      const { rows: counts } = await client.query<{ count: number }>(
        'SELECT count(*)::int AS count FROM "TutoringOffer" WHERE "organizationId" = $1',
        [auth.access.organizationId],
      );
      if (counts[0].count >= 5) {
        await client.query('ROLLBACK');
        return NextResponse.json({ error: 'trial_limit' }, { status: 403 });
      }
    }
    const key = locationName.toLowerCase();
    const { rows: aliases } = await client.query<{ id: string; name: string }>(
      `SELECT l.id, l.name FROM "PlaceAlias" a JOIN "SpecificLocation" l ON l.id = a."targetId"
       WHERE a.kind = 'LOCATION' AND a."typedName" = $1 LIMIT 1`,
      [key],
    );
    let location = aliases[0] ?? null;
    if (!location) {
      const { rows } = await client.query<{ id: string; name: string }>(
        `SELECT id, name FROM "SpecificLocation" WHERE lower(name) = $1
         AND COALESCE("seferId", '') = $2 AND COALESCE("subCity", '') = $3 LIMIT 1`,
        [key, seferId ?? '', subCity],
      );
      location = rows[0] ?? null;
    }
    if (!location) {
      const { rows } = await client.query<{ id: string; name: string }>(
        `INSERT INTO "SpecificLocation" (name, "seferId", "subCity", status, "proposedByTelegramId")
         VALUES ($1, $2, $3, 'PENDING', $4) RETURNING id, name`,
        [locationName, seferId, subCity, telegramId],
      );
      location = rows[0];
      locationPending = true;
    }
    await client.query(
      `INSERT INTO "SavedPlace" ("telegramId", kind, name, "targetId")
       VALUES ($1, 'LOCATION', $2, $3)
       ON CONFLICT ("telegramId", kind, name) DO UPDATE SET "targetId" = EXCLUDED."targetId"`,
      [telegramId, location.name, location.id],
    );
    const { rows: offers } = await client.query<{ id: string }>(
      `INSERT INTO "TutoringOffer"
       ("organizationId", "title", "gradeLevel", "gradeLevels", "subject", "subjects",
        "subCity", "locationDetail", "monthlySalaryEtb", "salaryUnit", "salaryAmountEtb",
        "sessionHours", "sessionsPerWeek", "preferredTutorGender", "requirements",
        "seferId", "locationId", "status")
       VALUES ($1, $2, $3, $4::text[], $5, $6::text[], $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, 'OPEN')
       RETURNING id`,
      [auth.access.organizationId, title, grades[0] ?? 'Not specified', grades, parsedSubjects.values[0] ?? null,
        parsedSubjects.values, subCity, location.name, monthlySalaryEtb, salaryUnit, salaryAmountEtb,
        sessionHours, sessionsPerWeek, preferredTutorGender, requirements, seferId, location.id],
    );
    offerId = offers[0].id;
    await client.query(
      `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef", metadata)
       SELECT "auditRef", 'AGENCY', 'OFFER_CREATED', 'TUTORING_OFFER', $2::uuid, '{}'::jsonb
       FROM "Organization" WHERE id = $1`,
      [auth.access.organizationId, offerId],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  return NextResponse.json({ ok: true, offerId, locationPending }, { status: 201 });
}, 'mobile-business-offer-create');
