import 'server-only';
import type { PoolClient } from 'pg';
import { pool } from './db';
import { canSeeOfferSql } from './early-access';

// Records a tutor's application, using the same rules as the bot's "I applied" button.
// Returns 'applied', 'already', or 'unavailable'.
export async function applyToOffer(
  telegramId: number,
  offerId: string,
  executor: Pick<PoolClient, 'query'> = pool,
): Promise<'applied' | 'already' | 'unavailable'> {
  const { rows } = await executor.query<{ offerId: string }>(
    `INSERT INTO "OfferApplication" ("subscriberId", "offerId")
     SELECT s.id, t.id
     FROM "TelegramSubscriber" s
     JOIN "TutoringOffer" t ON t.id = $2 AND t.status = 'OPEN'
       AND ${canSeeOfferSql('t', '$1::bigint')}
     JOIN "Organization" o ON o.id = t."organizationId" AND o.status IN ('ACTIVE', 'TRIAL')
     WHERE s."telegramId" = $1
       AND s."subCity" IS NOT NULL
       AND s."phoneNumber" IS NOT NULL
       AND (t."preferredTutorGender" IS NULL OR t."preferredTutorGender" = 'ANY' OR t."preferredTutorGender" = s.gender)
     ON CONFLICT ("subscriberId", "offerId") DO NOTHING
     RETURNING "offerId"`,
    [telegramId, offerId],
  );
  if (rows.length) return 'applied';
  const { rows: prior } = await executor.query(
    `SELECT 1 FROM "OfferApplication" a JOIN "TelegramSubscriber" s ON s.id = a."subscriberId"
     WHERE s."telegramId" = $1 AND a."offerId" = $2`,
    [telegramId, offerId],
  );
  return prior.length ? 'already' : 'unavailable';
}
