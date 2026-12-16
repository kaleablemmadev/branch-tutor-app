import { withApiErrorHandling } from '@/lib/api-handler';
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { getBusinessAccess } from '@/lib/business-access';
import { geminiJson } from '@/lib/gemini';
import { SUB_CITIES } from '@/lib/areas';

// Turns an owner's short note into draft offer fields. Nothing is saved here; the owner reviews the fields.
export const POST = withApiErrorHandling(async (req: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const access = await getBusinessAccess(Number(session.telegramId));
  if (!access) return NextResponse.json({ error: 'Only business owners can use this.' }, { status: 403 });

  const body = (await req.json().catch(() => null)) as { note?: unknown } | null;
  const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 1000) : '';
  if (note.length < 10) return NextResponse.json({ error: 'Write a little more about the offer.' }, { status: 400 });

  const draft = await geminiJson<Record<string, unknown>>(
    `Extract tutoring offer details from this owner note (Ethiopia). Note: ${JSON.stringify(note)}
Known sub-cities: ${JSON.stringify(SUB_CITIES)}
Answer only with JSON with these keys, using null when the note does not say:
{"subCity": one of the known sub-cities or null, "subjects": string or null, "requirements": string or null, "locationDetail": string or null, "sessionsPerWeek": integer 1-7 or null, "sessionHours": number 1-4 or null}
Do not invent details that are not in the note.`,
  );
  if (!draft) return NextResponse.json({ error: 'The assistant is unavailable. Fill the form by hand.' }, { status: 503 });

  const clean = {
    subCity: typeof draft.subCity === 'string' && (SUB_CITIES as readonly string[]).includes(draft.subCity) ? draft.subCity : null,
    subjects: typeof draft.subjects === 'string' ? draft.subjects.slice(0, 200) : null,
    requirements: typeof draft.requirements === 'string' ? draft.requirements.slice(0, 500) : null,
    locationDetail: typeof draft.locationDetail === 'string' ? draft.locationDetail.slice(0, 200) : null,
    sessionsPerWeek: Number.isInteger(draft.sessionsPerWeek) && (draft.sessionsPerWeek as number) >= 1 && (draft.sessionsPerWeek as number) <= 7 ? draft.sessionsPerWeek : null,
    sessionHours: typeof draft.sessionHours === 'number' && draft.sessionHours >= 1 && draft.sessionHours <= 4 ? draft.sessionHours : null,
  };
  return NextResponse.json({ draft: clean });
}, 'offer-draft');
