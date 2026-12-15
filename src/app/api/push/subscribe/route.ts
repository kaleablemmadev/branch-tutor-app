import { NextResponse } from 'next/server';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';

// Saves this device's push subscription for the signed-in tutor. Stored as JSON in the token column.
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const sub = (await request.json().catch(() => null)) as { endpoint?: string; keys?: { p256dh?: string; auth?: string } } | null;
  if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) return NextResponse.json({ error: 'subscription' }, { status: 400 });

  await pool.query(
    `INSERT INTO "PushDevice" ("subscriberId", token, platform)
     SELECT s.id, $2, 'web' FROM "TelegramSubscriber" s WHERE s."telegramId" = $1
     ON CONFLICT (token) DO UPDATE SET "lastSeenAt" = now()`,
    [Number(session.telegramId), JSON.stringify({ endpoint: sub.endpoint, keys: sub.keys })],
  );
  return NextResponse.json({ ok: true });
}
