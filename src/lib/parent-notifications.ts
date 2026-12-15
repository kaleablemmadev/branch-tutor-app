import 'server-only';
import { pool } from './db';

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
    await pool.query(
    `INSERT INTO "ParentNotification" ("parentId", category, title, message, href, "sourceKey")
     SELECT $1, $2, $3, $4, $5, $6
     WHERE NOT EXISTS (
       SELECT 1 FROM "ParentNotificationPreference"
       WHERE "parentId" = $1 AND category = $2 AND enabled = false
     )
     ON CONFLICT ("sourceKey") DO NOTHING`,
      [input.parentId, input.category, input.title, input.message, input.href, input.sourceKey],
    );
  } catch (error) {
    console.error('Parent notification could not be stored:', error);
  }
}
