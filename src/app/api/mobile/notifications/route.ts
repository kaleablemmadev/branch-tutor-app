import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { refreshQueue, nextNotification } from '@/lib/notification-queue';

export const GET = withApiErrorHandling(async () => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  await refreshQueue(Number(session.telegramId));
  const notification = await nextNotification(Number(session.telegramId));
  return NextResponse.json({ notification }, { headers: { 'Cache-Control': 'no-store' } });
}, 'mobile-notifications');
