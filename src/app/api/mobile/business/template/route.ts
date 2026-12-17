import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { getOfferTemplate, saveOfferTemplate } from '@/lib/business-tools';

// Mobile offer template: read and save. Saving needs the offers:edit permission.
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const result = await getOfferTemplate(Number(session.telegramId));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 403 });
  return NextResponse.json({ template: result.template }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PUT(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { template?: unknown };
  const result = await saveOfferTemplate(Number(session.telegramId), String(body.template ?? ''));
  if (!result.ok) {
    return NextResponse.json({ error: result.error, bad: result.bad }, { status: result.error === 'permission' ? 403 : 422 });
  }
  return NextResponse.json({ ok: true });
}
