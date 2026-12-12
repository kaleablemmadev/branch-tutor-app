import 'server-only';
import { pool } from './db';

// Looks up everything the bot knows about a Telegram account, using the same tables and rules as the bot's role check.
export type TutorAccount = { subCity: string; grades: string[]; status: string; gender: string | null; seferId: string | null };
export type BusinessAccount = { name: string; status: string };
export type Account = {
  tutor: TutorAccount | null;
  business: BusinessAccount | null;
  isParent: boolean;
};

export async function getAccount(telegramId: string): Promise<Account> {
  const id = Number(telegramId);

  const [tutorRes, businessRes, parentRes] = await Promise.all([
    pool.query<TutorAccount>(
      `SELECT "subCity", grades, status, gender, "seferId" FROM "TelegramSubscriber"
       WHERE "telegramId" = $1 AND "subCity" IS NOT NULL LIMIT 1`,
      [id],
    ),
    pool.query<BusinessAccount>(
      `SELECT name, status FROM "Organization"
       WHERE "telegramUserId" = $1 AND status IN ('ACTIVE', 'TRIAL', 'PENDING_APPROVAL')
       ORDER BY CASE WHEN status = 'ACTIVE' THEN 0 ELSE 1 END LIMIT 1`,
      [id],
    ),
    pool.query(`SELECT 1 FROM "Parent" WHERE "telegramId" = $1 LIMIT 1`, [id]),
  ]);

  return {
    tutor: tutorRes.rows[0] ?? null,
    business: businessRes.rows[0] ?? null,
    isParent: parentRes.rows.length > 0,
  };
}
