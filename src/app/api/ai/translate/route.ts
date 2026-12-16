import { withApiErrorHandling } from '@/lib/api-handler';
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { geminiJson } from '@/lib/gemini';

// Translates a short offer summary into Amharic on request. The result is shown, never stored.
export const POST = withApiErrorHandling(async (req: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { text?: unknown } | null;
  const text = typeof body?.text === 'string' ? body.text.trim().slice(0, 800) : '';
  if (text.length < 2) return NextResponse.json({ error: 'Nothing to translate.' }, { status: 400 });
  const out = await geminiJson<{ text: string }>(
    `Translate this tutoring offer text into Amharic (Ethiopic script). Keep names, numbers and sub-city names. Text: ${JSON.stringify(text)}
Answer only with JSON: {"text": string}.`,
  );
  if (!out?.text) return NextResponse.json({ error: 'Translation unavailable right now.' }, { status: 503 });
  return NextResponse.json({ text: String(out.text).slice(0, 1200) });
}, 'translate');
