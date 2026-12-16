import { withApiErrorHandling } from '@/lib/api-handler';
import { NextResponse, after } from 'next/server';
import { getSession } from '@/lib/session';
import { refreshQueue, nextNotification } from '@/lib/notification-queue';
import { pushToTutor } from '@/lib/push';

// Returns the next queued notification (one at a time). Queues new matching offers first.
export const GET = withApiErrorHandling(async () => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const telegramId = Number(session.telegramId);
  const added = await refreshQueue(telegramId);
  if (added > 0) {
    // Push is sent after the response so a slow push service never delays the queue.
    after(() => pushToTutor(telegramId, 'New tutoring offer', `${added} new offer${added === 1 ? '' : 's'} match your profile.`).catch((err) => console.error('Push skipped:', err)));
  }
  const next = await nextNotification(telegramId);
  return NextResponse.json({ notification: next });
}, 'notifications');