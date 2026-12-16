import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';
import { hasBusinessPermissionForOffer } from '@/lib/business-access';

export const GET = withApiErrorHandling(async (_request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const { id } = await params;
  const allowed = await hasBusinessPermissionForOffer(id, Number(session.telegramId), 'applicants:view');
  if (!allowed) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const { rows } = await pool.query(
    `SELECT s."telegramId"::text AS id, COALESCE(s."firstName", 'Tutor') AS name,
            s."subCity", s.grades, s.subjects, s.gender,
            CASE WHEN a.status = 'ACCEPTED' AND a."phoneRevealedAt" IS NOT NULL THEN s."phoneNumber" ELSE NULL END AS phone,
            a."pipelineStage" AS stage, a.status, a."createdAt",
            a."ownerNote", p."ownerConfirmedAt", p."tutorConfirmedAt"
     FROM "OfferApplication" a
     JOIN "TelegramSubscriber" s ON s.id = a."subscriberId"
     LEFT JOIN "PlacementOutcome" p ON p."subscriberId" = a."subscriberId" AND p."offerId" = a."offerId"
     WHERE a."offerId" = $1 ORDER BY a."createdAt" DESC LIMIT 200`,
    [id],
  );
  const { rows: externalRows } = await pool.query(
    `SELECT id, "fullName" AS name, "subCity", grades, subjects, gender,
            "phoneNumber" AS phone, experience, message, "pipelineStage" AS stage,
            "pipelineStage" AS status, "createdAt", "ownerNote"
     FROM "ExternalTutorApplication" WHERE "offerId" = $1
     ORDER BY "createdAt" DESC LIMIT 200`,
    [id],
  );
  const applicants = [
    ...rows.map((row) => ({ ...row, source: 'REGISTERED' as const })),
    ...externalRows.map((row) => ({ ...row, source: 'EXTERNAL' as const })),
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 300);
  return NextResponse.json({ applicants }, { headers: { 'Cache-Control': 'no-store' } });
}, 'mobile-business-applicants');
