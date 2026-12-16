import { withApiErrorHandling } from '@/lib/api-handler';
import { NextResponse } from 'next/server';
import { put } from '@vercel/blob';
import { pool } from '@/lib/db';
import { activeDocuments } from '@/lib/documents';
import { getSession } from '@/lib/session';
import { ALLOWED_TYPES, DOCUMENT_KINDS, MAX_BYTES, type DocumentKind } from '@/lib/documents';

export const GET = withApiErrorHandling(async () => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const { rows } = await pool.query<{ id: string }>(
    'SELECT id FROM "TelegramSubscriber" WHERE "telegramId" = $1 AND "subCity" IS NOT NULL LIMIT 1',
    [Number(session.telegramId)],
  );
  if (!rows[0]) return NextResponse.json({ error: 'not_registered' }, { status: 403 });
  const documents = await activeDocuments(rows[0].id);
  return NextResponse.json({ documents }, { headers: { 'Cache-Control': 'no-store' } });
}, 'documents-list');

// Uploads one document to private storage and records it. Replaces the previous file of the same kind.
export const POST = withApiErrorHandling(async (request: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });

  const form = await request.formData();
  const kind = String(form.get('kind') ?? '') as DocumentKind;
  const file = form.get('file');
  if (!DOCUMENT_KINDS.some((k) => k.key === kind)) return NextResponse.json({ error: 'kind' }, { status: 400 });
  if (!(file instanceof File)) return NextResponse.json({ error: 'file' }, { status: 400 });
  if (!(ALLOWED_TYPES as readonly string[]).includes(file.type)) return NextResponse.json({ error: 'type' }, { status: 400 });
  if (file.size === 0 || file.size > MAX_BYTES) return NextResponse.json({ error: 'size' }, { status: 400 });

  const { rows } = await pool.query<{ id: string }>(
    `SELECT id FROM "TelegramSubscriber" WHERE "telegramId" = $1`,
    [Number(session.telegramId)],
  );
  const subscriberId = rows[0]?.id;
  if (!subscriberId) return NextResponse.json({ error: 'not-registered' }, { status: 403 });

  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const blob = await put(`tutors/${subscriberId}/${kind.toLowerCase()}-${Date.now()}.${ext}`, file, {
    access: 'private',
    contentType: file.type,
    addRandomSuffix: true,
  });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE "TutorDocument" SET "deletedAt" = now()
       WHERE "subscriberId" = $1 AND kind = $2 AND "deletedAt" IS NULL`,
      [subscriberId, kind],
    );
    await client.query(
      `INSERT INTO "TutorDocument" ("subscriberId", kind, "blobPath", "mimeType", "sizeBytes")
       VALUES ($1, $2, $3, $4, $5)`,
      [subscriberId, kind, blob.pathname, file.type, file.size],
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }

  return NextResponse.json({ ok: true });
}, 'documents');
