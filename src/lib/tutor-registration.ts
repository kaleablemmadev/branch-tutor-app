import 'server-only';
import { pool } from '@/lib/db';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import { getApprovedSefers } from '@/lib/sefers';
import { parseSubjects, SALARY_VALUES } from '@/lib/tutor-rules';
import { decideSefer } from '@/lib/sefer-ai';

// Shared by the website form (server action) and the mobile API. Same rules and writes.
export type TutorRegistrationInput = {
  subCity: string;
  grades: string[];
  seferId: string;
  phoneNumber: string;
  subjects: string;
  gender: string;
  minSalary: string;
  proposedSefer: string;
  ref: string;
};

export type TutorRegistrationResult =
  | { ok: true; sefer: 'matched' | 'pending' | 'none' }
  | { ok: false; error: 'area' | 'grades' | 'phone' | 'salary' | 'sefer_name' | 'sefer_exists' | string };

export async function registerTutor(telegramId: number, input: TutorRegistrationInput): Promise<TutorRegistrationResult> {
  const subCity = input.subCity;
  if (!(SUB_CITIES as readonly string[]).includes(subCity)) return { ok: false, error: 'area' };

  const grades = input.grades.filter((g) => (GRADES as readonly string[]).includes(g));
  if (grades.length === 0) return { ok: false, error: 'grades' };

  // The sefer is optional and must be an approved sefer in the chosen sub-city. It orders offers only.
  const seferId = (await getApprovedSefers()).find((s) => s.id === input.seferId && s.subCity === subCity)?.id ?? null;

  const phoneRaw = input.phoneNumber.trim();
  const phone = phoneRaw === '' ? null : phoneRaw.replace(/\s+/g, '');
  if (phone !== null && !/^\+?[0-9]{9,15}$/.test(phone)) return { ok: false, error: 'phone' };

  const subjects = parseSubjects(input.subjects);
  if (subjects.error) return { ok: false, error: subjects.error };
  const gender = input.gender === 'MALE' || input.gender === 'FEMALE' ? input.gender : null;
  const minSalary = input.minSalary === 'any' || input.minSalary === '' ? null : Number(input.minSalary);
  if (minSalary !== null && !SALARY_VALUES.includes(minSalary)) return { ok: false, error: 'salary' };

  const proposedName = input.proposedSefer.trim().replace(/\s+/g, ' ').slice(0, 40);
  if (proposedName && proposedName.length < 2) return { ok: false, error: 'sefer_name' };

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
    const ref = input.ref.trim().toUpperCase();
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

  if (!proposedName) return { ok: true, sefer: 'none' };

  // Same name as an approved sefer in this sub-city? Attach it instead of queuing a duplicate.
  const { rows: approved } = await pool.query<{ id: string; name: string }>(
    `SELECT id, name FROM "Sefer" WHERE "subCity" = $1 AND status = 'APPROVED'`,
    [subCity],
  );
  const decision = await decideSefer(proposedName, approved);
  if (decision.decision === 'MATCH') {
    await pool.query(`UPDATE "TelegramSubscriber" SET "seferId" = $1 WHERE "telegramId" = $2`, [decision.seferId, telegramId]);
    return { ok: true, sefer: 'matched' };
  }
  try {
    await pool.query(
      `INSERT INTO "Sefer" (name, "subCity", status, "proposedByTelegramId") VALUES ($1, $2, 'PENDING', $3)`,
      [proposedName, subCity, telegramId],
    );
  } catch (err) {
    if ((err as { code?: string }).code === '23505') return { ok: false, error: 'sefer_exists' };
    throw err;
  }
  return { ok: true, sefer: 'pending' };
}
