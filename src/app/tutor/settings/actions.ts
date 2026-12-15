'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { del } from '@vercel/blob';
import { pool } from '@/lib/db';
import { getSession, SESSION_COOKIE } from '@/lib/session';

// The same stored values the bot's /settings writes.
export async function updateAlerts(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor/settings');
  const telegramId = Number(session.telegramId);

  const action = String(formData.get('action') ?? '');
  const { rows } = await pool.query<{ id: string }>(`SELECT id FROM "TelegramSubscriber" WHERE "telegramId" = $1`, [telegramId]);
  const sub = rows[0];
  if (!sub) redirect('/register/tutor');

  if (action === 'alerts:on' || action === 'alerts:off') {
    await pool.query(
      `INSERT INTO "NotificationPreference" ("subscriberId", "category", "enabled")
       VALUES ($1, 'OFFER_ALERTS', $2)
       ON CONFLICT ("subscriberId", "category") DO UPDATE SET "enabled" = EXCLUDED."enabled"`,
      [sub.id, action === 'alerts:on'],
    );
  } else if (action === 'pause') {
    await pool.query(
      `UPDATE "TelegramSubscriber" SET status = 'PAUSED', "pausedUntil" = now() + interval '30 days' WHERE id = $1`,
      [sub.id],
    );
  } else if (action === 'resume') {
    await pool.query(`UPDATE "TelegramSubscriber" SET status = 'ACTIVE', "pausedUntil" = NULL WHERE id = $1`, [sub.id]);
  } else if (action === 'stop') {
    await pool.query(`UPDATE "TelegramSubscriber" SET status = 'STOPPED' WHERE id = $1`, [sub.id]);
  } else {
    redirect('/tutor/settings');
  }

  revalidatePath('/tutor/settings');
  revalidatePath('/tutor');
  redirect('/tutor/settings');
}

// Brings back the offers from a sefer the tutor marked "Too far". Same effect as the bot's Undo.
export async function undoTooFarSefer(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor/settings');
  const seferId = String(formData.get('seferId') ?? '');
  await pool.query(
    `DELETE FROM "SeferExclusion" x USING "TelegramSubscriber" s
     WHERE x."subscriberId" = s.id AND s."telegramId" = $1 AND x."seferId" = $2 AND x.kind = 'TOO_FAR'`,
    [Number(session.telegramId), seferId],
  );
  revalidatePath('/tutor/settings');
  revalidatePath('/tutor');
}

// Permanently deletes the tutor's account data, the same as the bot's account departure for tutors.
// Documents and the profile photo are removed from private storage too.
export async function deleteTutorAccount(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor/settings');
  if (String(formData.get('confirm') ?? '') !== 'DELETE') redirect('/tutor/settings?error=confirm');

  const telegramId = Number(session.telegramId);
  const { rows } = await pool.query<{ id: string; auditRef: string }>(
    `SELECT id, "auditRef" FROM "TelegramSubscriber" WHERE "telegramId" = $1`,
    [telegramId],
  );
  const tutor = rows[0];
  if (!tutor) redirect('/tutor/settings?error=notfound');

  const { rows: docs } = await pool.query<{ blobPath: string }>(
    `SELECT "blobPath" FROM "TutorDocument" WHERE "subscriberId" = $1`,
    [tutor.id],
  );

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`DELETE FROM "Feedback" WHERE "fromTelegramId" = $1 AND role = 'TUTOR'`, [telegramId]);
    await client.query(
      `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType") VALUES ($1, 'TUTOR', 'ACCOUNT_LEFT', 'TUTOR')`,
      [tutor.auditRef],
    );
    // Cascades remove preferences, delivery history, applications, responses, sefer exclusions, documents and queued notifications.
    await client.query(`DELETE FROM "TelegramSubscriber" WHERE id = $1`, [tutor.id]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }

  for (const d of docs) {
    await del(d.blobPath).catch((err) => console.error('Could not remove a deleted document:', err));
  }

  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect('/?deleted=1');
}

// Tutors choose whether to get one summary of offers they missed during quiet hours.
export async function setQuietListMode(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor/settings');
  const enabled = String(formData.get('enabled') ?? '') === '1';
  await pool.query(
    `INSERT INTO "NotificationPreference" ("subscriberId", category, enabled)
     SELECT id, 'OFFER_LIST', $2 FROM "TelegramSubscriber" WHERE "telegramId" = $1
     ON CONFLICT ("subscriberId", category) DO UPDATE SET enabled = EXCLUDED.enabled`,
    [Number(session.telegramId), enabled],
  );
  revalidatePath('/tutor/settings');
}
