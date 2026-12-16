import { NextResponse } from 'next/server';
import { parseExternalApplicant, submitExternalApplicant } from '@/lib/external-applicant';

// Public: the invite token is the credential. Same rules and writes as the website form.
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const grades = Array.isArray(body.grades) ? body.grades.map(String) : [];
  const input = parseExternalApplicant({ ...body, token }, grades);
  const result = await submitExternalApplicant(input);
  if (result.ok) return NextResponse.json({ ok: true });
  const status = result.reason === 'token' ? 404 : result.reason === 'duplicate' ? 409 : 422;
  return NextResponse.json({ ok: false, error: result.reason }, { status });
}
