import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { getAccount } from '@/lib/account';
import { registerBusiness } from '@/lib/business-signup';

// Mobile business sign-up. Same rules as the web form. Requires a Bearer session.
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const account = await getAccount(session.telegramId);
  if (account.business) return NextResponse.json({ error: 'already_registered' }, { status: 409 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'invalid' }, { status: 400 });

  const result = await registerBusiness(Number(session.telegramId), {
    name: String(body.name ?? ''),
    destination: String(body.destination ?? ''),
    ownerUsername: String(body.ownerUsername ?? ''),
    groupUsername: String(body.groupUsername ?? ''),
    channelUsername: String(body.channelUsername ?? ''),
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 422 });
  return NextResponse.json({ ok: true, failures: result.failures });
}
