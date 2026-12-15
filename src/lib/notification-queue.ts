import 'server-only';
import type { PoolClient } from 'pg';
import { pool } from './db';
import { canSeeOfferSql } from './early-access';
import { areasNear } from './nearby-areas';

// The app's notification stack. New matching offers are queued per tutor and shown one at a time.
// Queued items wait on the server, so they are there when the phone comes back online.

export type QueuedOffer = {
  notificationId: string;
  offerId: string;
  title: string;
  subCity: string;
  locationDetail: string;
  salaryLabel: string;
  requirements: string | null;
  seferName: string | null;
  remaining: number;
};

// Adds matching open offers the tutor hasn't been queued for yet. Same core rules as the bot's alerts.
export async function refreshQueue(telegramId: number): Promise<number> {
  const { rows: subscribers } = await pool.query<{ subCity: string | null }>(
    `SELECT "subCity" FROM "TelegramSubscriber" WHERE "telegramId" = $1 AND status = 'ACTIVE' LIMIT 1`,
    [telegramId],
  );
  const subCity = subscribers[0]?.subCity;
  if (!subCity) return 0;
  const nearbyAreas = areasNear(subCity);
  if (nearbyAreas.length === 0) return 0;

  const result = await pool.query(
    `INSERT INTO "AppNotification" ("subscriberId", type, payload)
     SELECT s.id, 'OFFER', jsonb_build_object('offerId', t.id)
     FROM "TelegramSubscriber" s
     JOIN "TutoringOffer" t ON t."subCity" = ANY($2::text[])
     JOIN "Organization" o ON o.id = t."organizationId" AND o.status IN ('ACTIVE', 'TRIAL')
     WHERE s."telegramId" = $1
       AND s.status = 'ACTIVE'
       AND t.status = 'OPEN'
       AND ${canSeeOfferSql('t', '$1::bigint')}
       AND s.grades @> t."gradeLevels"
       AND (s."minSalaryEtb" IS NULL OR s."minSalaryEtb" <= t."monthlySalaryEtb")
       AND (t."preferredTutorGender" IS NULL OR t."preferredTutorGender" = 'ANY' OR t."preferredTutorGender" = s.gender)
       AND NOT EXISTS (SELECT 1 FROM "AppNotification" n WHERE n."subscriberId" = s.id AND n.payload->>'offerId' = t.id)
       AND NOT EXISTS (SELECT 1 FROM "SeferExclusion" x WHERE x."subscriberId" = s.id AND x."seferId" = t."seferId" AND x.kind = 'TOO_FAR')
       AND t."postedAt" > now() - interval '14 days'
     ORDER BY t."postedAt" ASC
     LIMIT 20`,
    [telegramId, nearbyAreas],
  );
  return result.rowCount ?? 0;
}

// The oldest queued notification, marked as shown. Returns null when the stack is empty.
export async function nextNotification(telegramId: number): Promise<QueuedOffer | null> {
  const { rows } = await pool.query(
    `WITH next AS (
       SELECT n.id FROM "AppNotification" n
       JOIN "TelegramSubscriber" s ON s.id = n."subscriberId"
       JOIN "TutoringOffer" t ON t.id = n.payload->>'offerId'
       WHERE s."telegramId" = $1 AND n.status IN ('QUEUED', 'SENT') AND n.type = 'OFFER'
         AND NOT EXISTS (
           SELECT 1 FROM "SeferExclusion" x
           WHERE x."subscriberId" = s.id AND x."seferId" = t."seferId" AND x.kind = 'TOO_FAR'
         )
       ORDER BY CASE WHEN n.status = 'SENT' THEN 0 ELSE 1 END,
                COALESCE(n."sentAt", n."createdAt") ASC
       LIMIT 1
     ), shown AS (
       UPDATE "AppNotification" n SET status = 'SENT', "sentAt" = COALESCE(n."sentAt", now())
       FROM next WHERE n.id = next.id AND n.status IN ('QUEUED', 'SENT')
       RETURNING n.id, n.payload
     )
     SELECT shown.id AS "notificationId", t.id AS "offerId", t.title, t."subCity", t."locationDetail",
            t."salaryUnit", t."salaryAmountEtb", t."monthlySalaryEtb", t.requirements, sf.name AS "seferName",
            (SELECT count(*)::int FROM "AppNotification" n2
               JOIN "TelegramSubscriber" s2 ON s2.id = n2."subscriberId"
               WHERE s2."telegramId" = $1 AND n2.status = 'QUEUED' AND n2.type = 'OFFER') AS remaining
     FROM shown
     JOIN "TutoringOffer" t ON t.id = shown.payload->>'offerId'
     LEFT JOIN "Sefer" sf ON sf.id = t."seferId"`,
    [telegramId],
  );
  const r = rows[0];
  if (!r) return null;
  return {
    notificationId: r.notificationId,
    offerId: r.offerId,
    title: r.title,
    subCity: r.subCity,
    locationDetail: r.locationDetail,
    salaryLabel: r.salaryUnit === 'HOUR' ? `${Number(r.salaryAmountEtb).toLocaleString()} ETB / hour` : `${Number(r.salaryAmountEtb).toLocaleString()} ETB / month`,
    requirements: r.requirements,
    seferName: r.seferName,
    remaining: Math.max(0, r.remaining - 1),
  };
}

// Records the tutor's answer to a queued notification. "far" hides the sefer's offers, as the bot does.
export async function answerNotification(
  telegramId: number,
  notificationId: string,
  action: 'apply' | 'far',
  executor: Pick<PoolClient, 'query'> = pool,
) {
  const { rows } = await executor.query<{ offerId: string; seferId: string | null }>(
    `UPDATE "AppNotification" n SET status = 'ANSWERED', "answeredAt" = now()
     FROM "TelegramSubscriber" s, "TutoringOffer" t
     WHERE n.id = $1 AND s.id = n."subscriberId" AND s."telegramId" = $2
       AND t.id = n.payload->>'offerId'
       AND n.status = 'SENT'
     RETURNING t.id AS "offerId", t."seferId"`,
    [notificationId, telegramId],
  );
  const row = rows[0];
  if (!row) return { ok: false as const };

  if (action === 'far') {
    await executor.query(
      `INSERT INTO "OfferResponse" ("subscriberId", "offerId", kind)
       SELECT s.id, $2, 'TOO_FAR' FROM "TelegramSubscriber" s WHERE s."telegramId" = $1
       ON CONFLICT DO NOTHING`,
      [telegramId, row.offerId],
    );
    if (row.seferId) {
      await executor.query(
        `INSERT INTO "SeferExclusion" ("subscriberId", "seferId", kind)
         SELECT s.id, $2, 'TOO_FAR' FROM "TelegramSubscriber" s WHERE s."telegramId" = $1
         ON CONFLICT DO NOTHING`,
        [telegramId, row.seferId],
      );
    }
  }
  return { ok: true as const, offerId: row.offerId };
}
