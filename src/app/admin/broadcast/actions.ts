'use server';

import { notFound, redirect } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';

const AUDIENCES = ['agencies', 'tutors', 'parents', 'all'] as const;
type Audience = (typeof AUDIENCES)[number];

async function requireAdmin() {
  const session = await getSession();
  const adminId = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);
  if (!session || !adminId || Number(session.telegramId) !== adminId) notFound();
  return session;
}

// Queues one message per recipient through the outbox, so the bot sends them at a safe pace.
export async function sendBroadcast(formData: FormData) {
  const session = await requireAdmin();
  const audience = String(formData.get('audience') ?? '') as Audience;
  const text = String(formData.get('text') ?? '').trim();
  if (!AUDIENCES.includes(audience)) redirect('/admin/broadcast?error=audience');
  if (text.length < 5 || text.length > 1000) redirect('/admin/broadcast?error=length');
  if (formData.get('confirmed') !== 'yes') redirect('/admin/broadcast?error=confirm');

  const parts: string[] = [];
  if (audience === 'agencies' || audience === 'all') {
    parts.push(`SELECT "telegramUserId"::bigint AS tg FROM "Organization"
      WHERE "telegramUserId" IS NOT NULL AND status NOT IN ('LEFT', 'REJECTED', 'PENDING_APPROVAL')`);
  }
  if (audience === 'tutors' || audience === 'all') {
    parts.push(`SELECT "telegramId"::bigint AS tg FROM "TelegramSubscriber" WHERE status IN ('ACTIVE', 'PAUSED')`);
  }
  if (audience === 'parents' || audience === 'all') {
    parts.push(`SELECT "telegramId"::bigint AS tg FROM "Parent" WHERE "telegramId" IS NOT NULL`);
  }

  const client = await pool.connect();
  let queued = 0;
  try {
    await client.query('BEGIN');
    const { rowCount } = await client.query(
      `INSERT INTO "OutboundMessage" (recipient, text)
       SELECT DISTINCT tg, $1 FROM (${parts.join(' UNION ')}) recipients`,
      [text],
    );
    queued = rowCount ?? 0;
    await client.query(
      `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef", metadata)
       SELECT auditRef, 'ADMIN', 'BROADCAST_SENT', 'SYSTEM', NULL, $2::jsonb
       FROM (SELECT "auditRef"::uuid AS auditRef FROM "TelegramSubscriber" WHERE "telegramId" = $1) actor`,
      [Number(session.telegramId), JSON.stringify({ audience, queued })],
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }

  redirect(`/admin/broadcast?queued=${queued}`);
}
