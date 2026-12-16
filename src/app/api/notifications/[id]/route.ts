import { withApiErrorHandling } from '@/lib/api-handler';
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';
import { answerNotification } from '@/lib/notification-queue';
import { applyToOffer } from '@/lib/apply';

// The tutor answer and its business effects commit or roll back together.
export const POST = withApiErrorHandling(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as { action?: string };
  if (body.action !== 'apply' && body.action !== 'far') return NextResponse.json({ error: 'action' }, { status: 400 });

  const telegramId = Number(session.telegramId);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const answered = await answerNotification(telegramId, id, body.action, client);
    if (!answered.ok) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'gone' }, { status: 409 });
    }

    if (body.action === 'apply') {
      const result = await applyToOffer(telegramId, answered.offerId, client);
      await client.query('COMMIT');
      return NextResponse.json({ ok: true, applied: result });
    }

    await client.query('COMMIT');
    return NextResponse.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}, 'notification-answer');
