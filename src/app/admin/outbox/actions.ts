'use server';

import { notFound } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';

async function requireAdmin() {
  const session = await getSession();
  const adminId = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);
  if (!session || !adminId || Number(session.telegramId) !== adminId) notFound();
  return Number(session.telegramId);
}

export async function retryOutboundMessage(formData: FormData) {
  const telegramId = await requireAdmin();
  const messageId = String(formData.get('messageId') ?? '').trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(messageId)) return;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ id: string; attempts: number }>(
      `UPDATE "OutboundMessage"
       SET status = 'PENDING', attempts = 0, "nextAttemptAt" = now(), "lastError" = NULL
       WHERE id = $1::uuid AND status = 'FAILED'
       RETURNING id::text, attempts`,
      [messageId],
    );
    if (rows[0]) {
      const { rows: admins } = await client.query<{ auditRef: string }>(
        `SELECT "auditRef"::text AS "auditRef"
         FROM "TelegramSubscriber" WHERE "telegramId" = $1 LIMIT 1`,
        [telegramId],
      );
      if (admins[0]?.auditRef) {
        await client.query(
          `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef", metadata)
           VALUES ($1::uuid, 'ADMIN', 'OUTBOUND_MESSAGE_REQUEUED', 'OUTBOUND_MESSAGE', $2::uuid, $3::jsonb)`,
          [admins[0].auditRef, messageId, JSON.stringify({ previousAttempts: rows[0].attempts })],
        );
      }
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  revalidatePath('/admin/outbox');
}
