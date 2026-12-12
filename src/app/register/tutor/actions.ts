'use server';

import { redirect } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';

// Saves a tutor's area and grades to the same TelegramSubscriber table the bot uses.
// Subjects, salary and gender stay optional, as in the bot: a missing subject means "any".
export async function saveTutor(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/register/tutor');

  const subCity = String(formData.get('subCity') ?? '');
  if (!(SUB_CITIES as readonly string[]).includes(subCity)) redirect('/register/tutor?error=area');

  const grades = formData.getAll('grades').map(String).filter((g) => (GRADES as readonly string[]).includes(g));
  if (grades.length === 0) redirect('/register/tutor?error=grades');

  const telegramId = Number(session.telegramId);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ auditRef: string; created: boolean }>(
      `INSERT INTO "TelegramSubscriber" ("telegramId", "sourceChannel", "subCity", grades)
       VALUES ($1, 'app', $2, $3::text[])
       ON CONFLICT ("telegramId") DO UPDATE
         SET "subCity" = EXCLUDED."subCity", grades = EXCLUDED.grades
       RETURNING "auditRef", (xmax = 0) AS created`,
      [telegramId, subCity, grades],
    );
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

  redirect('/register/tutor/done');
}
