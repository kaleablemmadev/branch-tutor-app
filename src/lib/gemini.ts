import 'server-only';

// Thin Gemini client. Returns parsed JSON or null; never throws into a user request.
// Needs GEMINI_API_KEY in Vercel. GEMINI_MODEL is optional.
const MODEL = process.env.GEMINI_MODEL ?? 'gemini-2.5-flash';

// Best-effort daily cap per server instance (resets at UTC midnight). It limits runaway spend;
// it is not an exact global count across instances.
const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT ?? 300);
let counterDay = '';
let counter = 0;

function takeAllowance(): boolean {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== counterDay) { counterDay = today; counter = 0; }
  if (counter >= DAILY_LIMIT) return false;
  counter++;
  return true;
}

export async function geminiJson<T>(prompt: string): Promise<T | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  if (!takeAllowance()) {
    console.error('Gemini daily limit reached');
    return null;
  }
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      console.error('Gemini request failed with status', res.status);
      return null;
    }
    const body = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = body.candidates?.[0]?.content?.parts?.[0]?.text;
    return text ? (JSON.parse(text) as T) : null;
  } catch (err) {
    console.error('Gemini call failed:', err);
    return null;
  }
}

// Sends one image plus a question. Same daily cap and fail-safe behaviour as geminiJson.
export async function geminiJsonWithImage<T>(prompt: string, bytes: Uint8Array, mimeType: string): Promise<T | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  if (!takeAllowance()) return null;
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: Buffer.from(bytes).toString('base64') } }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = body.candidates?.[0]?.content?.parts?.[0]?.text;
    return text ? (JSON.parse(text) as T) : null;
  } catch (err) {
    console.error('Gemini image call failed:', err);
    return null;
  }
}
