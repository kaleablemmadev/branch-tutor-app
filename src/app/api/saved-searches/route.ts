import { withApiErrorHandling } from '@/lib/api-handler';
import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';

function cleanList(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > 20) return null;
  const items = value.map((item) => String(item).trim());
  if (items.some((item) => !item || item.length > 80)) return null;
  return [...new Set(items)];
}

export const GET = withApiErrorHandling(async () => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });

  const { rows } = await pool.query(
    `SELECT f.id, f.name, f.query, f.grades, f.areas, f.gender, f."createdAt", f."notificationsEnabled"
     FROM "TutorSavedSearch" f
     JOIN "TelegramSubscriber" s ON s.id = f."subscriberId"
     WHERE s."telegramId" = $1 AND s.status = 'ACTIVE'
     ORDER BY f."createdAt" DESC
     LIMIT 30`,
    [Number(session.telegramId)],
  );
  return NextResponse.json({ searches: rows });
}, 'saved-searches');

export const POST = withApiErrorHandling(async (request: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as {
    name?: string; query?: string; grades?: unknown; areas?: unknown; gender?: string | null;
  };
  const name = String(body.name ?? '').trim();
  const query = String(body.query ?? '').trim();
  const grades = cleanList(body.grades);
  const areas = cleanList(body.areas);
  const gender = body.gender || null;

  if (!name || name.length > 80 || query.length > 160 || !grades || !areas ||
      (gender !== null && gender !== 'MALE' && gender !== 'FEMALE')) {
    return NextResponse.json({ error: 'invalid_search' }, { status: 400 });
  }

  const { rows: subscribers } = await pool.query<{ id: string }>(
    `SELECT id FROM "TelegramSubscriber"
     WHERE "telegramId" = $1 AND status = 'ACTIVE' LIMIT 1`,
    [Number(session.telegramId)],
  );
  if (!subscribers[0]) return NextResponse.json({ error: 'tutor_inactive' }, { status: 403 });

  const { rows } = await pool.query(
    `INSERT INTO "TutorSavedSearch" (id, "subscriberId", name, query, grades, areas, gender)
     VALUES ($1, $2, $3, $4, $5::text[], $6::text[], $7)
     ON CONFLICT ("subscriberId", name)
     DO UPDATE SET query = EXCLUDED.query, grades = EXCLUDED.grades,
                   areas = EXCLUDED.areas, gender = EXCLUDED.gender, "createdAt" = now()
     RETURNING id, name, query, grades, areas, gender, "createdAt", "notificationsEnabled"`,
    [randomUUID(), subscribers[0].id, name, query, grades, areas, gender],
  );
  return NextResponse.json({ search: rows[0] });
}, 'saved-searches');

export const DELETE = withApiErrorHandling(async (request: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as { id?: string };
  const id = String(body.id ?? '').trim();
  if (!id || id.length > 80) return NextResponse.json({ error: 'invalid_id' }, { status: 400 });

  await pool.query(
    `DELETE FROM "TutorSavedSearch" f
     USING "TelegramSubscriber" s
     WHERE f."subscriberId" = s.id AND s."telegramId" = $1 AND f.id = $2`,
    [Number(session.telegramId), id],
  );
  return NextResponse.json({ ok: true });
}, 'saved-searches');

export const PATCH = withApiErrorHandling(async (request: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { id?: string; notificationsEnabled?: boolean };
  const id = String(body.id ?? '').trim();
  if (!id || id.length > 80 || typeof body.notificationsEnabled !== 'boolean') {
    return NextResponse.json({ error: 'invalid_update' }, { status: 400 });
  }
  const { rows } = await pool.query(
    `UPDATE "TutorSavedSearch" f SET "notificationsEnabled" = $3
     FROM "TelegramSubscriber" s
     WHERE f."subscriberId" = s.id AND s."telegramId" = $1 AND f.id = $2
     RETURNING f.id, f."notificationsEnabled"`,
    [Number(session.telegramId), id, body.notificationsEnabled],
  );
  if (!rows[0]) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json({ search: rows[0] });
}, 'saved-searches');
