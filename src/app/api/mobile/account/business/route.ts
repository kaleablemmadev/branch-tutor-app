import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { deleteBusinessNow } from '@/lib/account-deletion';

// Mobile business deletion: owners only, and only when the business has no history.
export async function DELETE(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { confirm?: unknown };
  if (body.confirm !== 'DELETE') return NextResponse.json({ error: 'confirm' }, { status: 422 });
  const result = await deleteBusinessNow(Number(session.telegramId));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.error === 'owner' ? 403 : 409 });
  return NextResponse.json({ ok: true });
}
