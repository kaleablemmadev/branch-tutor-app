'use server';

import { redirect } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import { getApprovedSefers } from '@/lib/sefers';
import { parseSubjects, SALARY_VALUES } from '@/lib/tutor-rules';
import { decideSefer } from '@/lib/sefer-ai';

// Saves a tutor's area and grades to the same TelegramSubscriber table the bot uses.
// Subjects, salary and gender stay optional, as in the bot: a missing subject means "any".
export async function saveTutor(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/register/tutor');

  const subCity = String(formData.get('subCity') ?? '');
  if (!(SUB_CITIES as readonly string[]).includes(subCity)) redirect('/register/tutor?error=area');

  const grades = formData.getAll('grades').map(String).filter((g) => (GRADES as readonly string[]).includes(g));
  if (grades.length === 0) redirect('/register/tutor?error=grades');

  // The sefer is optional and must be an approved sefer in the chosen sub-city (as in the bot).
  // It orders offers only; it never decides matching.
  const seferRaw = String(formData.get('seferId') ?? '');
  const seferId = (await getApprovedSefers()).find((s) => s.id === seferRaw && s.subCity === subCity)?.id ?? null;

  // Phone number: shared only after an application is accepted by both sides.
  const phoneRaw = String(formData.get('phoneNumber') ?? '').trim();
  const phone = phoneRaw === '' ? null : phoneRaw.replace(/\s+/g, '');
  if (phone !== null && !/^\+?[0-9]{9,15}$/.test(phone)) redirect('/register/tutor?error=phone');

  // Optional answers, with the same limits as the bot.
  const subjects = parseSubjects(String(formData.get('subjects') ?? ''));
  if (subjects.error) redirect(`/register/tutor?error=${subjects.error}`);
  const genderRaw = String(formData.get('gender') ?? '');
  const gender = genderRaw === 'MALE' || genderRaw === 'FEMALE' ? genderRaw : null;
  const salaryRaw = String(formData.get('minSalary') ?? 'any');
  const minSalary = salaryRaw === 'any' ? null : Number(salaryRaw);
  if (minSalary !== null && !SALARY_VALUES.includes(minSalary)) redirect('/register/tutor?error=salary');

  // A proposed sefer is saved as PENDING. It is attached to the tutor only after an admin approves it.
  const proposedName = String(formData.get('proposedSefer') ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
  if (proposedName && proposedName.length < 2) redirect('/register/tutor?error=sefer_name');

  const telegramId = Number(session.telegramId);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ auditRef: string; created: boolean }>(
      `INSERT INTO "TelegramSubscriber" ("telegramId", "sourceChannel", "subCity", grades, "seferId", subjects, gender, "minSalaryEtb", "phoneNumber")
       VALUES ($1, 'app', $2, $3::text[], $4, $5::text[], $6, $7, $8)
       ON CONFLICT ("telegramId") DO UPDATE
         SET "subCity" = EXCLUDED."subCity", grades = EXCLUDED.grades, "seferId" = EXCLUDED."seferId",
             subjects = EXCLUDED.subjects, gender = EXCLUDED.gender, "minSalaryEtb" = EXCLUDED."minSalaryEtb", "phoneNumber" = EXCLUDED."phoneNumber"
       RETURNING "auditRef", (xmax = 0) AS created`,
      [telegramId, subCity, grades, seferId, subjects.values, gender, minSalary, phone],
    );
    // Referral: credit the code only the first time this tutor registers, and never to themselves.
    const ref = String(formData.get('ref') ?? '').trim().toUpperCase();
    if (rows[0]?.created && /^T[0-9A-Z]{4,12}$/.test(ref)) {
      await client.query(
        `UPDATE "Referral" SET "usedByTelegramId" = $2
         WHERE code = $1 AND "usedByTelegramId" IS NULL AND "referrerTelegramId" <> $2`,
        [ref, telegramId],
      );
    }
    if (rows[0]?.created) {
      await client.query(
        `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType")
         VALUES ($1, 'TUTOR', 'ACCOUNT_CREATED', 'TUTOR')`,
        [rows[0].auditRef],
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }

  if (proposedName) {
    // Same name as an approved sefer in this sub-city? Attach it instead of queuing a duplicate.
    const { rows: approved } = await pool.query<{ id: string; name: string }>(
      `SELECT id, name FROM "Sefer" WHERE "subCity" = $1 AND status = 'APPROVED'`,
      [subCity],
    );
    const decision = await decideSefer(proposedName, approved);
    if (decision.decision === 'MATCH') {
      await pool.query(`UPDATE "TelegramSubscriber" SET "seferId" = $1 WHERE "telegramId" = $2`, [decision.seferId, telegramId]);
      redirect('/register/tutor/done?sefer=matched');
    }
    try {
      await pool.query(
        `INSERT INTO "Sefer" (name, "subCity", status, "proposedByTelegramId") VALUES ($1, $2, 'PENDING', $3)`,
        [proposedName, subCity, telegramId],
      );
    } catch (err) {
      if ((err as { code?: string }).code === '23505') redirect('/register/tutor?error=sefer_exists');
      throw err;
    }
    redirect('/register/tutor/done?sefer=pending');
  }

  redirect('/register/tutor/done');
}
