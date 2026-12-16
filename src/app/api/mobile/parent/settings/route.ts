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
    contactName?: unknown; contactHandle?: unknown; preferences?: unknown;
  } | null;
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'invalid' }, { status: 400 });

  const hasContactName = Object.prototype.hasOwnProperty.call(body, 'contactName');
  const hasContactHandle = Object.prototype.hasOwnProperty.call(body, 'contactHandle');
  const hasPreferences = Object.prototype.hasOwnProperty.call(body, 'preferences');
  if (!hasContactName && !hasContactHandle && !hasPreferences) return NextResponse.json({ error: 'empty_update' }, { status: 400 });

  const contactName = body.contactName === null ? null
    : typeof body.contactName === 'string' ? body.contactName.trim().replace(/\s+/g, ' ').slice(0, 100) || null : null;
  if (hasContactName && body.contactName !== null && typeof body.contactName !== 'string') {
    return NextResponse.json({ error: 'contact_name' }, { status: 400 });
  }
  const contactHandle = typeof body.contactHandle === 'string' ? body.contactHandle.trim().slice(0, 100) : '';
  if (hasContactHandle && contactHandle.length < 3) return NextResponse.json({ error: 'contact' }, { status: 400 });

  let preferences: Record<string, boolean> | null = null;
  if (hasPreferences) {
    if (!body.preferences || typeof body.preferences !== 'object' || Array.isArray(body.preferences)) {
      return NextResponse.json({ error: 'preferences' }, { status: 400 });
    }
    const raw = body.preferences as Record<string, unknown>;
    if (Object.keys(raw).some((key) => !(CATEGORIES as readonly string[]).includes(key)) ||
        Object.values(raw).some((value) => typeof value !== 'boolean')) {
      return NextResponse.json({ error: 'preferences' }, { status: 400 });
    }
    preferences = raw as Record<string, boolean>;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ id: string; auditRef: string }>(
      `UPDATE "Parent"
       SET "contactName" = CASE WHEN $2::boolean THEN $3::text ELSE "contactName" END,
           "contactHandle" = CASE WHEN $4::boolean THEN $5::text ELSE "contactHandle" END
       WHERE "telegramId" = $1 RETURNING id, "auditRef"`,
      [Number(session.telegramId), hasContactName, contactName, hasContactHandle, hasContactHandle ? contactHandle : null],
    );
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'not_registered' }, { status: 403 });
    }
    if (hasContactName || hasContactHandle) {
      await client.query(
        `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
         VALUES ($1, 'PARENT', 'PARENT_CONTACT_UPDATED', 'PARENT', $2)`,
        [rows[0].auditRef, rows[0].id],
      );
    }
    if (preferences) {
      for (const category of CATEGORIES) {
        if (typeof preferences[category] !== 'boolean') continue;
        await client.query(
          `INSERT INTO "ParentNotificationPreference" ("parentId", category, enabled)
           VALUES ($1, $2, $3) ON CONFLICT ("parentId", category)
           DO UPDATE SET enabled = EXCLUDED.enabled, "updatedAt" = now()`,
          [rows[0].id, category, preferences[category]],
        );
      }
    }
    await client.query('COMMIT');
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally { client.release(); }
}, 'mobile-parent-settings-update');
