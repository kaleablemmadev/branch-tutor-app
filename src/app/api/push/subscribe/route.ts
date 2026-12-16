import { withApiErrorHandling } from '@/lib/api-handler';
import { NextResponse } from 'next/server';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';

// Saves this device's push subscription for the signed-in tutor. Stored as JSON in the token column.
export const POST = withApiErrorHandling(async (request: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const sub = (await request.json().catch(() => null)) as { endpoint?: string; keys?: { p256dh?: string; auth?: string } } | null;
  if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth ||
      sub.endpoint.length > 2048 || sub.keys.p256dh.length > 200 || sub.keys.auth.length > 100 ||
      !/^[A-Za-z0-9_-]{20,200}$/.test(sub.keys.p256dh) ||
      !/^[A-Za-z0-9_-]{10,100}$/.test(sub.keys.auth)) {
    return NextResponse.json({ error: 'subscription' }, { status: 400 });
  }
  let endpoint: URL;
  try { endpoint = new URL(sub.endpoint); } catch { return NextResponse.json({ error: 'subscription' }, { status: 400 }); }
  const host = endpoint.hostname.toLowerCase();
  const allowedPushHost = host === 'fcm.googleapis.com' ||
    host === 'web.push.apple.com' ||
    host === 'updates.push.services.mozilla.com' ||
    host.endsWith('.push.services.mozilla.com') ||
    host.endsWith('.notify.windows.com');
  if (endpoint.protocol !== 'https:' || !allowedPushHost) {
    return NextResponse.json({ error: 'subscription' }, { status: 400 });
  }

  const { rows } = await pool.query(
    `INSERT INTO "PushDevice" ("subscriberId", token, platform)
     SELECT s.id, $2, 'web' FROM "TelegramSubscriber" s
     WHERE s."telegramId" = $1 AND s.status = 'ACTIVE'
     ON CONFLICT (token) DO UPDATE
       SET "subscriberId" = EXCLUDED."subscriberId", "lastSeenAt" = now()
     RETURNING id`,
    [Number(session.telegramId), JSON.stringify({ endpoint: sub.endpoint, keys: sub.keys })],
  );
  if (!rows[0]) return NextResponse.json({ error: 'tutor_inactive' }, { status: 403 });
  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
}, 'subscribe');
