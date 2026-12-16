import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';

const CATEGORIES = ['REQUEST_UPDATES', 'TUTOR_INTRODUCTIONS', 'PLACEMENT_UPDATES'] as const;

export const GET = withApiErrorHandling(async () => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const { rows } = await pool.query<{ id: string; contactName: string | null; contactHandle: string | null }>(
    'SELECT id, "contactName", "contactHandle" FROM "Parent" WHERE "telegramId" = $1 LIMIT 1',
    [Number(session.telegramId)],
  );
  if (!rows[0]) return NextResponse.json({ error: 'not_registered' }, { status: 403 });
  const { rows: preferences } = await pool.query<{ category: string; enabled: boolean }>(
    'SELECT category, enabled FROM "ParentNotificationPreference" WHERE "parentId" = $1',
    [rows[0].id],
  );
  return NextResponse.json({
    profile: { contactName: rows[0].contactName, contactHandle: rows[0].contactHandle },
    preferences: Object.fromEntries(CATEGORIES.map((category) => [category, preferences.find((p) => p.category === category)?.enabled ?? true])),
  }, { headers: { 'Cache-Control': 'no-store' } });
}, 'mobile-parent-settings');

export const PATCH = withApiErrorHandling(async (request: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const body = await request.json().catch(() => null) as {
    contactName?: unknown; contactHandle?: unknown; preferences?: Record<string, unknown>;
  } | null;
  if (!body) return NextResponse.json({ error: 'invalid' }, { status: 400 });
  const contactName = typeof body.contactName === 'string' ? body.contactName.trim().slice(0, 100) || null : null;
  const contactHandle = typeof body.contactHandle === 'string' ? body.contactHandle.trim().slice(0, 100) : '';
  if (contactHandle.length < 3) return NextResponse.json({ error: 'contact' }, { status: 400 });
  const { rows } = await pool.query<{ id: string; auditRef: string }>(
    'UPDATE "Parent" SET "contactName" = $2, "contactHandle" = $3 WHERE "telegramId" = $1 RETURNING id, "auditRef"',
    [Number(session.telegramId), contactName, contactHandle],
  );
  if (!rows[0]) return NextResponse.json({ error: 'not_registered' }, { status: 403 });
  await pool.query(
    `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
     VALUES ($1, 'PARENT', 'PARENT_CONTACT_UPDATED', 'PARENT', $2)`,
    [rows[0].auditRef, rows[0].id],
  );
  if (body.preferences && typeof body.preferences === 'object') {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const category of CATEGORIES) {
        if (typeof body.preferences[category] !== 'boolean') continue;
        await client.query(
          `INSERT INTO "ParentNotificationPreference" ("parentId", category, enabled)
           VALUES ($1, $2, $3) ON CONFLICT ("parentId", category)
           DO UPDATE SET enabled = EXCLUDED.enabled, "updatedAt" = now()`,
          [rows[0].id, category, body.preferences[category]],
        );
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally { client.release(); }
  }
  return NextResponse.json({ ok: true });
}, 'mobile-parent-settings-update');
