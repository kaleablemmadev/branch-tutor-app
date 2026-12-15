'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';

const CATEGORIES = ['REQUEST_UPDATES', 'TUTOR_INTRODUCTIONS', 'PLACEMENT_UPDATES'] as const;

export async function markParentNotificationRead(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/parent/notifications');
  const id = String(formData.get('notificationId') ?? '').trim();
  if (id) await pool.query(
    `UPDATE "ParentNotification" n SET "readAt" = now()
     FROM "Parent" p WHERE n.id = $1 AND n."parentId" = p.id AND p."telegramId" = $2 AND n."readAt" IS NULL`,
    [id, Number(session.telegramId)],
  );
  revalidatePath('/parent/notifications');
  revalidatePath('/parent');
}

export async function markAllParentNotificationsRead() {
  const session = await getSession();
  if (!session) redirect('/signin?next=/parent/notifications');
  await pool.query(
    `UPDATE "ParentNotification" n SET "readAt" = now()
     FROM "Parent" p WHERE n."parentId" = p.id AND p."telegramId" = $1 AND n."readAt" IS NULL`,
    [Number(session.telegramId)],
  );
  revalidatePath('/parent/notifications');
  revalidatePath('/parent');
}

export async function updateParentNotificationPreferences(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/parent/settings');
  const { rows } = await pool.query<{ id: string }>(
    `SELECT id FROM "Parent" WHERE "telegramId" = $1`,
    [Number(session.telegramId)],
  );
  if (!rows[0]) redirect('/register/parent');
  const parentId = rows[0].id;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const category of CATEGORIES) {
      const enabled = formData.get(category) === 'on';
      await client.query(
        `INSERT INTO "ParentNotificationPreference" ("parentId", category, enabled)
         VALUES ($1, $2, $3)
         ON CONFLICT ("parentId", category)
         DO UPDATE SET enabled = EXCLUDED.enabled, "updatedAt" = now()`,
        [parentId, category, enabled],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  revalidatePath('/parent/settings');
  redirect('/parent/settings?notifications=1');
}
