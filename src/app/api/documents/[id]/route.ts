import { withApiErrorHandling } from '@/lib/api-handler';
import { NextResponse } from 'next/server';
import { get } from '@vercel/blob';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';

// Streams one of the signed-in tutor's own documents. Nothing is public.
export const GET = withApiErrorHandling(async (_request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const session = await getSession();
  if (!session) return new NextResponse('Sign in first.', { status: 401 });
  const { id } = await params;

  const { rows } = await pool.query<{ blobPath: string; mimeType: string | null }>(
    `SELECT d."blobPath", d."mimeType" FROM "TutorDocument" d
     JOIN "TelegramSubscriber" s ON s.id = d."subscriberId"
     WHERE d.id = $1 AND s."telegramId" = $2 AND d."deletedAt" IS NULL`,
    [id, Number(session.telegramId)],
  );
  if (!rows[0]) return new NextResponse('Not found.', { status: 404 });

  const result = await get(rows[0].blobPath, { access: 'private' });
  if (!result || result.statusCode !== 200) return new NextResponse('Not found.', { status: 404 });

  return new NextResponse(result.stream, {
    headers: {
      'Content-Type': rows[0].mimeType ?? 'application/octet-stream',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}, '-id-');


export const DELETE = withApiErrorHandling(async (_request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const { id } = await params;
  const { rows } = await pool.query<{ id: string }>(
    `UPDATE "TutorDocument" d SET "deletedAt" = now()
     FROM "TelegramSubscriber" s
     WHERE d.id = $1 AND d."subscriberId" = s.id AND s."telegramId" = $2
       AND d."deletedAt" IS NULL
     RETURNING d.id`,
    [id, Number(session.telegramId)],
  );
  if (!rows[0]) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}, 'document-delete');
