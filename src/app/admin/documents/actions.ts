'use server';

import { get } from '@vercel/blob';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { geminiJsonWithImage } from '@/lib/gemini';

export type DocCheck = { file: string; readable: boolean; looksLikeResult: boolean; note: string } | { file: string; error: string };

async function requireAdmin() {
  const session = await getSession();
  const adminId = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);
  if (!session || !adminId || Number(session.telegramId) !== adminId) throw new Error('Not allowed');
}

// Advisory only: reads each uploaded image and reports whether it looks readable and like a result sheet.
// Nothing is saved or decided. The admin reviews the documents themselves.
export async function checkTutorDocuments(subscriberId: string): Promise<DocCheck[]> {
  await requireAdmin();
  const { rows } = await pool.query<{ kind: string; blobPath: string; mimeType: string | null }>(
    `SELECT kind, "blobPath", "mimeType" FROM "TutorDocument" WHERE "subscriberId" = $1 AND "deletedAt" IS NULL`,
    [subscriberId],
  );
  const results: DocCheck[] = [];
  for (const d of rows) {
    const mime = d.mimeType ?? 'image/jpeg';
    const r = await get(d.blobPath, { access: 'private' }).catch(() => null);
    if (!r || r.statusCode !== 200 || !r.stream) {
      results.push({ file: d.kind, error: 'Could not open this file.' });
      continue;
    }
    const bytes = new Uint8Array(await new Response(r.stream).arrayBuffer());
    const out = await geminiJsonWithImage<{ readable: boolean; looksLikeResult: boolean; note: string }>(
      `This is an uploaded document for a tutor application (kind: ${d.kind}). Is it readable, and does it look like a school result sheet or transcript? Do not read out names or ID numbers.
Answer only with JSON: {"readable": boolean, "looksLikeResult": boolean, "note": string}. Note under 20 words.`,
      bytes,
      mime,
    );
    results.push(out ? { file: d.kind, readable: !!out.readable, looksLikeResult: !!out.looksLikeResult, note: String(out.note ?? '').slice(0, 200) } : { file: d.kind, error: 'AI check unavailable.' });
  }
  return results;
}
