import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';

async function ownedOffer(offerId: string, telegramId: number) {
  const { rows } = await pool.query<{ id: string; status: string }>(
    `SELECT t.id, t.status FROM "TutoringOffer" t
     JOIN "Organization" o ON o.id = t."organizationId"
     WHERE t.id = $1 AND o."telegramUserId" = $2 LIMIT 1`,
    [offerId, telegramId],
  );
  return rows[0] ?? null;
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const { id } = await params;
  if (!(await ownedOffer(id, Number(session.telegramId)))) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const { rows } = await pool.query(
    `SELECT id, "createdAt", "expiresAt", "revokedAt", "usedAt"
     FROM "ExternalTutorInvite" WHERE "offerId" = $1
     ORDER BY "createdAt" DESC LIMIT 20`,
    [id],
  );
  return NextResponse.json({ invites: rows });
}

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const { id } = await params;
  const offer = await ownedOffer(id, Number(session.telegramId));
  if (!offer) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (offer.status !== 'OPEN') return NextResponse.json({ error: 'offer_closed' }, { status: 409 });

  const token = randomBytes(32).toString('base64url');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const inviteId = randomUUID();
  const { rows } = await pool.query(
    `INSERT INTO "ExternalTutorInvite" (id, "offerId", "tokenHash", "createdByTelegramId", "expiresAt")
     VALUES ($1, $2, $3, $4, now() + interval '14 days')
     RETURNING id, "createdAt", "expiresAt"`,
    [inviteId, id, tokenHash, Number(session.telegramId)],
  );
  const origin = new URL(_request.url).origin;
  return NextResponse.json({ invite: rows[0], url: `${origin}/apply/${token}` });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const { id } = await params;
  if (!(await ownedOffer(id, Number(session.telegramId)))) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const body = (await request.json().catch(() => ({}))) as { inviteId?: string };
  const inviteId = String(body.inviteId ?? '').trim();
  if (!inviteId) return NextResponse.json({ error: 'invite_id' }, { status: 400 });
  const result = await pool.query(
    `UPDATE "ExternalTutorInvite" SET "revokedAt" = now()
     WHERE id = $1 AND "offerId" = $2 AND "revokedAt" IS NULL AND "usedAt" IS NULL`,
    [inviteId, id],
  );
  return NextResponse.json({ ok: true, revoked: Boolean(result.rowCount) });
}
