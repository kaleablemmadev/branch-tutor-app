import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { registerTutor } from '@/lib/tutor-registration';

// Signed-in mobile users only. Same rules and writes as the website sign-up form.
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const str = (v: unknown) => (v == null ? '' : String(v));
  const result = await registerTutor(Number(session.telegramId), {
    subCity: str(body.subCity),
    grades: Array.isArray(body.grades) ? body.grades.map(String) : [],
    seferId: str(body.seferId),
    phoneNumber: str(body.phoneNumber),
    subjects: str(body.subjects),
    gender: str(body.gender),
    minSalary: str(body.minSalary) || 'any',
    proposedSefer: str(body.proposedSefer),
    ref: str(body.ref),
  });
  if (result.ok) return NextResponse.json({ ok: true, sefer: result.sefer });
  return NextResponse.json({ ok: false, error: result.error }, { status: 422 });
}
