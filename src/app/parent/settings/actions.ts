'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';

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
