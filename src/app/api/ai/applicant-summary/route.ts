import { withApiErrorHandling } from '@/lib/api-handler';
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { getBusinessAccess } from '@/lib/business-access';
import { getApplicant } from '@/lib/applicants';
import { geminiJson } from '@/lib/gemini';

// Owner-only, one-paragraph summary of an applicant. The prompt carries no name, phone or gender.
export const POST = withApiErrorHandling(async (req: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const ownerId = Number(session.telegramId);
  if (!(await getBusinessAccess(ownerId))) return NextResponse.json({ error: 'Only business owners can use this.' }, { status: 403 });

  const body = (await req.json().catch(() => null)) as { offerId?: unknown; tutorId?: unknown } | null;
  const offerId = typeof body?.offerId === 'string' ? body.offerId : '';
  const tutorId = typeof body?.tutorId === 'string' ? body.tutorId : '';
  if (!offerId || !tutorId) return NextResponse.json({ error: 'Missing applicant.' }, { status: 400 });

  const a = await getApplicant(offerId, tutorId, ownerId);
  if (!a) return NextResponse.json({ error: 'Applicant not found.' }, { status: 404 });

  const facts = { grades: a.grades, subjects: a.subjects, subCity: a.subCity, sefer: a.seferName };
  const out = await geminiJson<{ summary: string }>(
    `Summarise this tutor applicant for a tutoring business owner in 2 short sentences, in plain English. Facts: ${JSON.stringify(facts)}
Answer only with JSON: {"summary": string}. Only use the facts given. Do not guess experience or qualifications.`,
  );
  if (!out?.summary) return NextResponse.json({ error: 'Summary unavailable right now.' }, { status: 503 });
  return NextResponse.json({ summary: String(out.summary).slice(0, 400) });
}, 'applicant-summary');
