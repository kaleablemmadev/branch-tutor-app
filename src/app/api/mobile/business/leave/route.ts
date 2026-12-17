import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { requestBusinessLeave } from '@/lib/business-tools';

// Mobile closure request. Owners only; one pending request at a time.
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { reasonCode?: unknown; reasonText?: unknown };
  const result = await requestBusinessLeave(
    Number(session.telegramId),
    String(body.reasonCode ?? ''),
    typeof body.reasonText === 'string' ? body.reasonText : null,
  );
  if (!result.ok) {
    const status = result.error === 'owner' ? 403 : result.error === 'pending' ? 409 : 422;
    return NextResponse.json({ error: result.error }, { status });
  }
  return NextResponse.json({ ok: true });
}
