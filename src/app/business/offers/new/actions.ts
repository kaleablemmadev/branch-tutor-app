'use server';

import { redirect } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { getBusinessAccess } from '@/lib/business-access';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import { getApprovedSefers } from '@/lib/sefers';
import { parseSubjects } from '@/lib/tutor-rules';

const SESSION_OPTIONS = [2, 3, 4, 5] as const;
const WEEKS_PER_MONTH = 4.33;

function cleanName(value: string) {
  return value.replace(/\s+/g, ' ').trim().slice(0, 40);
}

export async function createOffer(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/business/offers/new');

  const access = await getBusinessAccess(session.telegramId);
  if (!access || !access.permissions.includes('offers:create') || !['ACTIVE', 'TRIAL'].includes(access.status)) {
    redirect('/business?error=not_approved');
  }
  const org = { id: access.organizationId, status: access.status };

  if (org.status === 'TRIAL') {
    const { rows } = await pool.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM "TutoringOffer" WHERE "organizationId" = $1`,
      [org.id],
    );
    if (rows[0].count >= 5) redirect('/business?error=trial_limit');
  }

  const grades = [...new Set(formData.getAll('grades').map(String).filter((g) => (GRADES as readonly string[]).includes(g)))];
  if (!grades.length) redirect('/business/offers/new?error=grades');

  const parsedSubjects = parseSubjects(String(formData.get('subjects') ?? ''));
  if (parsedSubjects.error || parsedSubjects.values.length === 0) redirect('/business/offers/new?error=subjects');
  const subjects = parsedSubjects.values;

  const subCity = String(formData.get('subCity') ?? '');
  if (!(SUB_CITIES as readonly string[]).includes(subCity)) redirect('/business/offers/new?error=area');

  const seferRaw = String(formData.get('seferId') ?? '');
  const seferId = seferRaw
    ? (await getApprovedSefers()).find((s) => s.id === seferRaw && s.subCity === subCity)?.id ?? null
    : null;
  if (seferRaw && !seferId) redirect('/business/offers/new?error=sefer');

  const locationName = cleanName(String(formData.get('locationDetail') ?? ''));
  if (locationName.length < 2) redirect('/business/offers/new?error=location');

  const sessionsPerWeek = Number(formData.get('sessionsPerWeek'));
  if (!(SESSION_OPTIONS as readonly number[]).includes(sessionsPerWeek)) redirect('/business/offers/new?error=sessions');

  const salaryUnit = String(formData.get('salaryUnit') ?? '');
  if (salaryUnit !== 'MONTH' && salaryUnit !== 'HOUR') redirect('/business/offers/new?error=salary');
  const salaryAmountEtb = Number(String(formData.get('salaryAmountEtb') ?? '').replace(/[,\s]/g, ''));
  const [minSalary, maxSalary] = salaryUnit === 'HOUR' ? [50, 5000] : [500, 20000];
  if (!Number.isInteger(salaryAmountEtb) || salaryAmountEtb < minSalary || salaryAmountEtb > maxSalary) {
    redirect('/business/offers/new?error=salary');
  }

  const sessionHours = Number(formData.get('sessionHours'));
  if (!Number.isFinite(sessionHours) || sessionHours < 1 || sessionHours > 8 || Math.round(sessionHours * 4) !== sessionHours * 4) {
    redirect('/business/offers/new?error=hours');
  }

  const genderRaw = String(formData.get('preferredTutorGender') ?? '');
  if (genderRaw !== 'ANY' && genderRaw !== 'MALE' && genderRaw !== 'FEMALE') {
    redirect('/business/offers/new?error=gender');
  }
  const preferredTutorGender = genderRaw;
  const requirements = String(formData.get('requirements') ?? '').trim().slice(0, 200) || null;

  const monthlySalaryEtb = salaryUnit === 'MONTH'
    ? salaryAmountEtb
    : Math.round((salaryAmountEtb * sessionHours * sessionsPerWeek * WEEKS_PER_MONTH) / 50) * 50;

  const gradesText = GRADES.every((g) => grades.includes(g)) ? 'All Grades' : grades.join(', ');
  const title = `Tutor (${gradesText})`;
  const { rows: similarRows } = await pool.query<{ id: string }>(
    `SELECT id FROM "TutoringOffer"
     WHERE "organizationId" = $1 AND status = 'OPEN' AND "subCity" = $2
       AND lower(COALESCE("locationDetail", '')) = lower($3)
       AND "gradeLevels" && $4::text[] AND subjects && $5::text[]
     ORDER BY "postedAt" DESC LIMIT 1`,
    [org.id, subCity, locationName, grades, subjects],
  );
  if (similarRows.length && formData.get('confirmSimilarOffer') !== 'yes') {
    redirect('/business/offers/new?error=similar');
  }
  const telegramId = Number(session.telegramId);
  const client = await pool.connect();
  let locationPending = false;

  try {
    await client.query('BEGIN');

    // Match the bot's place resolution: reuse an alias or an existing location in this scope.
    const key = locationName.toLowerCase();
    const { rows: aliasRows } = await client.query<{ id: string; name: string }>(
      `SELECT l.id, l.name FROM "PlaceAlias" a
       JOIN "SpecificLocation" l ON l.id = a."targetId"
       WHERE a.kind = 'LOCATION' AND a."typedName" = $1 LIMIT 1`,
      [key],
    );
    let location = aliasRows[0] ?? null;

    if (!location) {
      const { rows: existingRows } = await client.query<{ id: string; name: string }>(
        `SELECT id, name FROM "SpecificLocation"
         WHERE lower(name) = $1
           AND COALESCE("seferId", '') = $2
           AND COALESCE("subCity", '') = $3
         LIMIT 1`,
        [key, seferId ?? '', subCity],
      );
      location = existingRows[0] ?? null;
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

    const { rows: offerRows } = await client.query<{ id: string }>(
      `INSERT INTO "TutoringOffer"
       ("organizationId", "title", "gradeLevel", "gradeLevels", "subject", "subjects",
        "subCity", "locationDetail", "monthlySalaryEtb", "salaryUnit", "salaryAmountEtb",
        "sessionHours", "sessionsPerWeek", "preferredTutorGender", "requirements",
        "seferId", "locationId", "status")
       VALUES ($1, $2, $3, $4::text[], $5, $6::text[], $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, 'OPEN')
       RETURNING id`,
      [
        org.id, title, grades[0] ?? 'Not specified', grades, subjects[0] ?? null, subjects,
        subCity, location.name, monthlySalaryEtb, salaryUnit, salaryAmountEtb,
        sessionHours, sessionsPerWeek, preferredTutorGender, requirements,
        seferId, location.id,
      ],
    );

    await client.query(
      `INSERT INTO "AuditEvent"
       ("actorRef", "actorType", action, "entityType", "entityRef", metadata)
       SELECT "auditRef", 'AGENCY', 'OFFER_CREATED', 'TUTORING_OFFER', $2::uuid, '{}'::jsonb
       FROM "Organization" WHERE id = $1`,
      [org.id, offerRows[0].id],
    );

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  redirect(locationPending ? '/business?created=1&location=pending' : '/business?created=1');
}
