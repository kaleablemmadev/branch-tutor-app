'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';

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
