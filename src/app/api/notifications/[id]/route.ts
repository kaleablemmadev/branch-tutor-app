import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { answerNotification } from '@/lib/notification-queue';
import { applyToOffer } from '@/lib/apply';

// The tutor answers the shown notification: "apply" or "far".
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as { action?: string };
  if (body.action !== 'apply' && body.action !== 'far') return NextResponse.json({ error: 'action' }, { status: 400 });

  const telegramId = Number(session.telegramId);
  const answered = await answerNotification(telegramId, id, body.action);
  if (!answered.ok) return NextResponse.json({ error: 'gone' }, { status: 409 });

  if (body.action === 'apply') {
    const result = await applyToOffer(telegramId, answered.offerId);
    return NextResponse.json({ ok: true, applied: result });
  }
  return NextResponse.json({ ok: true });
}
