import 'server-only';

import { pool } from '@/lib/db';

function safeMetadata(value: Record<string, unknown>) {
  return JSON.stringify(value);
}

export async function recordBusinessAuditEvent(
  actorTelegramId: number,
  organizationId: string,
  action: string,
  entityType: string,
  entityRef: string | null,
  metadata: Record<string, unknown> = {},
) {
  await pool.query(
    `INSERT INTO "AuditEvent"
       ("actorRef", "actorType", action, "entityType", "entityRef", metadata)
     SELECT s."auditRef", 'AGENCY', $3, $4,
            CASE WHEN $5::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                 THEN $5::uuid ELSE NULL END,
            jsonb_build_object('organizationId', $2::text) || $6::jsonb
     FROM "TelegramSubscriber" s
     WHERE s."telegramId" = $1
       AND s."auditRef" IS NOT NULL`,
    [actorTelegramId, organizationId, action, entityType, entityRef, safeMetadata(metadata)],
  );
}

export async function recordOfferAuditEvent(
  actorTelegramId: number,
  offerId: string,
  action: string,
  metadata: Record<string, unknown> = {},
) {
  await pool.query(
    `INSERT INTO "AuditEvent"
       ("actorRef", "actorType", action, "entityType", "entityRef", metadata)
     SELECT s."auditRef", 'AGENCY', $3, 'OFFER',
            CASE WHEN t.id::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                 THEN t.id::uuid ELSE NULL END,
            jsonb_build_object('organizationId', t."organizationId", 'offerId', t.id) || $4::jsonb
     FROM "TutoringOffer" t
     JOIN "TelegramSubscriber" s ON s."telegramId" = $1
     WHERE t.id = $2
       AND s."auditRef" IS NOT NULL`,
    [actorTelegramId, offerId, action, safeMetadata(metadata)],
  );
}
