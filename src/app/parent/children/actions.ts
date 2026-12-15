'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';

async function getParent() {
  const session = await getSession();
  if (!session) redirect('/signin?next=/parent/children');
  const { rows } = await pool.query<{ id: string; auditRef: string }>(
    `SELECT id, "auditRef" FROM "Parent" WHERE "telegramId" = $1`,
    [Number(session.telegramId)],
  );
  if (!rows[0]) redirect('/register/parent');
  return rows[0];
}

export async function createParentChild(formData: FormData) {
  const parent = await getParent();
  const name = String(formData.get('name') ?? '').trim().slice(0, 60);
  if (name.length < 1) redirect('/parent/children?error=name');

  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO "ParentChild" (id, "parentId", name)
     VALUES (gen_random_uuid()::text, $1, $2) RETURNING id`,
    [parent.id, name],
  );
  await pool.query(
    `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
     VALUES ($1, 'PARENT', 'CHILD_PROFILE_CREATED', 'PARENT_CHILD', $2)`,
    [parent.auditRef, rows[0].id],
  );
  revalidatePath('/parent');
  revalidatePath('/parent/children');
  redirect('/parent/children?saved=1');
}

export async function renameParentChild(formData: FormData) {
  const parent = await getParent();
  const childId = String(formData.get('childId') ?? '').trim();
  const name = String(formData.get('name') ?? '').trim().slice(0, 60);
  if (!childId || name.length < 1) redirect('/parent/children?error=name');

  const { rows } = await pool.query<{ id: string }>(
    `UPDATE "ParentChild" SET name = $3, "updatedAt" = now()
     WHERE id = $1 AND "parentId" = $2 RETURNING id`,
    [childId, parent.id, name],
  );
  if (!rows[0]) redirect('/parent/children?error=missing');

  await pool.query(
    `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
     VALUES ($1, 'PARENT', 'CHILD_PROFILE_RENAMED', 'PARENT_CHILD', $2)`,
    [parent.auditRef, childId],
  );
  revalidatePath('/parent');
  revalidatePath('/parent/children');
  redirect('/parent/children?saved=1');
}
