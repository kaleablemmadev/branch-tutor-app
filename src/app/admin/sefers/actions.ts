'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { decideSefer, draftInitialSefers, normalizeSeferName } from '@/lib/sefer-ai';

async function requireAdmin() {
  const session = await getSession();
  const adminId = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);
  if (!session || !adminId || Number(session.telegramId) !== adminId) throw new Error('Not allowed');
}

// AI drafts starting sefers for one sub-city. Each draft is checked against existing sefers
// and queued for admin review. Nothing goes live until the admin approves it.
export async function generateInitialSefers(formData: FormData) {
  await requireAdmin();
  const subCity = String(formData.get('subCity') ?? '').trim().slice(0, 60);
  if (!subCity) return;

  const { rows: existing } = await pool.query<{ id: string; name: string }>(
    `SELECT id, name FROM "Sefer" WHERE "subCity" = $1 AND status = 'APPROVED'`,
    [subCity],
  );
  const drafts = await draftInitialSefers(subCity, 10);
  for (const draft of drafts) {
    const decision = await decideSefer(draft.name, existing);
    if (decision.decision === 'MATCH') continue; // already known
    await pool.query(
      `INSERT INTO "SeferSuggestion" (id, "subCity", "proposedName", "normalizedName", info, source, status, "matchedSeferId", "aiReason", "createdAt")
       VALUES ($1, $2, $3, $4, $5, 'AI_INITIAL', 'PENDING', NULL, $6, now())`,
      [randomUUID(), subCity, draft.name, normalizeSeferName(draft.name), draft.info, decision.reason],
    );
  }
  revalidatePath('/admin/sefers');
}

// Admin decides on one suggestion: create a new sefer, attach it to an existing one, or reject.
export async function decideSeferSuggestion(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get('id') ?? '');
  const action = String(formData.get('action') ?? '');
  const { rows } = await pool.query<{ subCity: string; proposedName: string; info: string | null; matchedSeferId: string | null; status: string }>(
    `SELECT "subCity", "proposedName", info, "matchedSeferId", status FROM "SeferSuggestion" WHERE id = $1`,
    [id],
  );
  const s = rows[0];
  if (!s || s.status !== 'PENDING') return revalidatePath('/admin/sefers');

  if (action === 'create') {
    const seferId = randomUUID();
    await pool.query(
      `INSERT INTO "Sefer" (id, name, "subCity", status, "proposedByTelegramId", "createdAt", "reviewedAt")
       VALUES ($1, $2, $3, 'APPROVED', NULL, now(), now())`,
      [seferId, s.proposedName, s.subCity],
    );
    await pool.query(
      `UPDATE "SeferSuggestion" SET status = 'CREATED', "createdSeferId" = $2, "decidedAt" = now() WHERE id = $1`,
      [id, seferId],
    );
  } else if (action === 'attach' && s.matchedSeferId) {
    await pool.query(`UPDATE "SeferSuggestion" SET status = 'ATTACHED', "decidedAt" = now() WHERE id = $1`, [id]);
  } else if (action === 'reject') {
    await pool.query(`UPDATE "SeferSuggestion" SET status = 'REJECTED', "decidedAt" = now() WHERE id = $1`, [id]);
  }
  revalidatePath('/admin/sefers');
}
