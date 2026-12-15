import 'server-only';
import { pool } from './db';
import { sendTelegramMessage } from './telegram';

export type ParentNotificationCategory = 'REQUEST_UPDATES' | 'TUTOR_INTRODUCTIONS' | 'PLACEMENT_UPDATES';

export async function createParentNotification(input: {
  parentId: string;
  category: ParentNotificationCategory;
  title: string;
  message: string;
  href: string;
  sourceKey: string;
}) {
  try {
    const { rows } = await pool.query<{ telegramId: string | null }>(
      `WITH inserted AS (
         INSERT INTO "ParentNotification" ("parentId", category, title, message, href, "sourceKey")
         SELECT $1, $2, $3, $4, $5, $6
         WHERE NOT EXISTS (
           SELECT 1 FROM "ParentNotificationPreference"
           WHERE "parentId" = $1 AND category = $2 AND enabled = false
         )
         ON CONFLICT ("sourceKey") DO NOTHING
         RETURNING "parentId", title, message
       )
       SELECT p."telegramId"::text AS "telegramId"
       FROM inserted i JOIN "Parent" p ON p.id = i."parentId"`,
      [input.parentId, input.category, input.title, input.message, input.href, input.sourceKey],
    );
    if (rows[0]?.telegramId) {
      await sendTelegramMessage(
        Number(rows[0].telegramId),
        `${input.title}\n\n${input.message}\n\nOpen Branch Tutor to view the update.`,
      );
    }
  } catch (error) {
    console.error('Parent notification could not be delivered:', error);
  }
}
