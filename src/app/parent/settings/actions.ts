'use server';

import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { pool } from '@/lib/db';
import { deleteParentAccount as deleteParentAccountRecord } from '@/lib/account-deletion';
import { getSession, SESSION_COOKIE } from '@/lib/session';

export async function updateParentProfile(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/parent/settings');

  const contactName = String(formData.get('contactName') ?? '').trim().slice(0, 100) || null;
  const contactHandle = String(formData.get('contactHandle') ?? '').trim().slice(0, 100);
  if (contactHandle.length < 3) redirect('/parent/settings?error=contact');

  const { rows } = await pool.query<{ id: string; auditRef: string }>(
    `UPDATE "Parent"
     SET "contactName" = $2, "contactHandle" = $3
     WHERE "telegramId" = $1
     RETURNING id, "auditRef"`,
    [Number(session.telegramId), contactName, contactHandle],
  );
  if (!rows[0]) redirect('/register/parent');

  await pool.query(
    `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
     VALUES ($1, 'PARENT', 'PARENT_CONTACT_UPDATED', 'PARENT', $2)`,
    [rows[0].auditRef, rows[0].id],
  );
  revalidatePath('/parent');
  revalidatePath('/parent/settings');
  redirect('/parent/settings?saved=1');
}

const PARENT_NOTIFICATION_CATEGORIES = ['REQUEST_UPDATES', 'TUTOR_INTRODUCTIONS', 'PLACEMENT_UPDATES'] as const;

export async function updateParentNotificationPreferences(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/parent/settings');
  const { rows } = await pool.query<{ id: string }>(
    `SELECT id FROM "Parent" WHERE "telegramId" = $1`,
    [Number(session.telegramId)],
  );
  if (!rows[0]) redirect('/register/parent');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const category of PARENT_NOTIFICATION_CATEGORIES) {
      const enabled = formData.get(category) === 'on';
      await client.query(
        `INSERT INTO "ParentNotificationPreference" ("parentId", category, enabled)
         VALUES ($1, $2, $3)
         ON CONFLICT ("parentId", category)
         DO UPDATE SET enabled = EXCLUDED.enabled, "updatedAt" = now()`,
        [rows[0].id, category, enabled],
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

// Same steps as the bot's account departure for parents. Requests linked to a placement are kept
// in anonymized form (the bot does the same), so the placement record stays intact.
export async function deleteParentAccount(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/parent/settings');
  if (String(formData.get('confirm') ?? '') !== 'DELETE') redirect('/parent/settings?error=confirm');

  const result = await deleteParentAccountRecord(Number(session.telegramId));
  if (!result.ok) redirect('/parent/settings?error=notfound');

  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect('/?deleted=1');
}
