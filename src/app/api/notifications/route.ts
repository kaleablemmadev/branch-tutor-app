import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { refreshQueue, nextNotification } from '@/lib/notification-queue';

// Returns the next queued notification (one at a time). Queues new matching offers first.
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const telegramId = Number(session.telegramId);
  await refreshQueue(telegramId);
  const next = await nextNotification(telegramId);
  return NextResponse.json({ notification: next });
}
