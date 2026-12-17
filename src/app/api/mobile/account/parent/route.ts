import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { deleteParentAccount } from '@/lib/account-deletion';

// Mobile parent account deletion. The app must send confirm "DELETE" and clears its own session on success.
export async function DELETE(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { confirm?: unknown };
  if (body.confirm !== 'DELETE') return NextResponse.json({ error: 'confirm' }, { status: 422 });
  const result = await deleteParentAccount(Number(session.telegramId));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 404 });
  return NextResponse.json({ ok: true });
}
