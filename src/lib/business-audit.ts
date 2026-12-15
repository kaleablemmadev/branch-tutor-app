import 'server-only';

import type { PoolClient } from 'pg';
import { pool } from '@/lib/db';

type QueryExecutor = Pick<PoolClient, 'query'>;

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
  executor: QueryExecutor = pool,
): Promise<boolean> {
  const result = await executor.query(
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
  return result.rowCount === 1;
}

export async function recordOfferAuditEvents(
  actorTelegramId: number,
  offerId: string,
  events: { action: string; metadata: Record<string, unknown> }[],
  executor: QueryExecutor = pool,
) {
  if (!events.length) return;
  const result = await executor.query(
    `INSERT INTO "AuditEvent"
       ("actorRef", "actorType", action, "entityType", "entityRef", metadata)
     SELECT s."auditRef", 'AGENCY', event.value->>'action', 'OFFER',
            CASE WHEN t.id::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                 THEN t.id::uuid ELSE NULL END,
            jsonb_build_object('organizationId', t."organizationId", 'offerId', t.id)
              || COALESCE(event.value->'metadata', '{}'::jsonb)
     FROM "TutoringOffer" t
     JOIN "TelegramSubscriber" s ON s."telegramId" = $1
     CROSS JOIN LATERAL jsonb_array_elements($3::jsonb) AS event(value)
     WHERE t.id = $2 AND s."auditRef" IS NOT NULL`,
    [actorTelegramId, offerId, JSON.stringify(events)],
  );
  if (result.rowCount !== events.length) {
    throw new Error('Could not record all applicant audit events');
  }
}

export async function recordTutorOfferAuditEvent(
  tutorTelegramId: number,
  offerId: string,
  action: string,
  metadata: Record<string, unknown> = {},
  executor: QueryExecutor = pool,
): Promise<boolean> {
  const result = await executor.query(
    `INSERT INTO "AuditEvent"
       ("actorRef", "actorType", action, "entityType", "entityRef", metadata)
     SELECT s."auditRef", 'TUTOR', $3, 'OFFER',
            CASE WHEN t.id::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                 THEN t.id::uuid ELSE NULL END,
            jsonb_build_object('offerId', t.id) || $4::jsonb
     FROM "TutoringOffer" t
     JOIN "TelegramSubscriber" s ON s."telegramId" = $1
     WHERE t.id = $2 AND s."auditRef" IS NOT NULL`,
    [tutorTelegramId, offerId, action, safeMetadata(metadata)],
  );
  return result.rowCount === 1;
}
