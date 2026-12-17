import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { registerParentRequest } from '@/lib/parent-signup';

// Mobile parent request. Same rules as the web form. Requires a Bearer session.
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'invalid' }, { status: 400 });

  const result = await registerParentRequest(Number(session.telegramId), {
    contact: String(body.contact ?? ''),
    childName: String(body.childName ?? ''),
    childId: String(body.childId ?? ''),
    grades: Array.isArray(body.grades) ? body.grades.map(String) : [],
    subCity: String(body.subCity ?? ''),
    sessionsPerWeek: Number(body.sessionsPerWeek),
    budgetEtb: typeof body.budgetEtb === 'number' ? body.budgetEtb : String(body.budgetEtb ?? ''),
    preferredTutorGender: String(body.preferredTutorGender ?? 'ANY'),
    locationDetail: String(body.locationDetail ?? ''),
    weakSubjects: String(body.weakSubjects ?? ''),
    notes: String(body.notes ?? ''),
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 422 });
  return NextResponse.json({ ok: true });
}
