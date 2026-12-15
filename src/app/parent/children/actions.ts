'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';

async function requireParent() {
  const session = await getSession();
  if (!session) redirect('/signin?next=/parent/children');
  const { rows } = await pool.query<{ id: string; auditRef: string }>(
    `SELECT id, "auditRef" FROM "Parent" WHERE "telegramId" = $1`,
    [Number(session.telegramId)],
  );
  if (!rows[0]) redirect('/register/parent');
  return rows[0];
}

export async function createChildProfile(formData: FormData) {
  const parent = await requireParent();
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

export async function renameChildProfile(formData: FormData) {
  const parent = await requireParent();
  const childId = String(formData.get('childId') ?? '').trim();
  const name = String(formData.get('name') ?? '').trim().slice(0, 60);
  if (!childId || name.length < 1) redirect('/parent/children?error=name');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ id: string }>(
      `UPDATE "ParentChild" SET name = $3, "updatedAt" = now()
       WHERE id = $1 AND "parentId" = $2 RETURNING id`,
      [childId, parent.id, name],
    );
    if (!rows[0]) {
      await client.query('ROLLBACK');
      redirect('/parent/children?error=not_found');
    }
    await client.query(
      `UPDATE "ParentRequest" SET "childName" = $3 WHERE "childId" = $1 AND "parentId" = $2`,
      [childId, parent.id, name],
    );
    await client.query(
      `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
       VALUES ($1, 'PARENT', 'CHILD_PROFILE_RENAMED', 'PARENT_CHILD', $2)`,
      [parent.auditRef, childId],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  revalidatePath('/parent');
  revalidatePath('/parent/children');
  redirect('/parent/children?saved=1');
}

export async function deleteUnusedChildProfile(formData: FormData) {
  const parent = await requireParent();
  const childId = String(formData.get('childId') ?? '').trim();
  if (!childId) redirect('/parent/children');
  const { rows } = await pool.query<{ id: string }>(
    `DELETE FROM "ParentChild" c
     WHERE c.id = $1 AND c."parentId" = $2
       AND NOT EXISTS (SELECT 1 FROM "ParentRequest" r WHERE r."childId" = c.id)
     RETURNING c.id`,
    [childId, parent.id],
  );
  if (!rows[0]) redirect('/parent/children?error=in_use');
  await pool.query(
    `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
     VALUES ($1, 'PARENT', 'CHILD_PROFILE_DELETED', 'PARENT_CHILD', $2)`,
    [parent.auditRef, childId],
  );
  revalidatePath('/parent');
  revalidatePath('/parent/children');
  redirect('/parent/children?saved=1');
}
