import 'server-only';

// Thin Gemini client. Returns parsed JSON or null; never throws into a user request.
// Needs GEMINI_API_KEY in Vercel. GEMINI_MODEL is optional.
const MODEL = process.env.GEMINI_MODEL ?? 'gemini-2.5-flash';

export async function geminiJson<T>(prompt: string): Promise<T | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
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
