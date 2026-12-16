import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';

export const GET = withApiErrorHandling(async (request: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const telegramId = Number(session.telegramId);
  const params = new URL(request.url).searchParams;
  const before = params.get('before');
  const beforeOfferId = params.get('beforeOfferId')?.trim() ?? null;
  const parsedBefore = before ? new Date(before) : null;
  const validOfferId = beforeOfferId ? /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(beforeOfferId) : false;
  if (
    (before && (!parsedBefore || !Number.isFinite(parsedBefore.getTime()) || parsedBefore.toISOString() !== before)) ||
    (before && !validOfferId) ||
    (!before && beforeOfferId)
  ) {
    return NextResponse.json({ error: 'invalid_cursor' }, { status: 400 });
  }
  const { rows } = await pool.query<{
    offerId: string; title: string; subCity: string; salaryUnit: string; salaryAmountEtb: number;
    monthlySalaryEtb: number; status: string; pipelineStage: string; appliedAt: Date;
    decidedAt: Date | null; ownerNote: string | null; tutorReply: string | null;
    tutorConfirmedAt: Date | null; ownerConfirmedAt: Date | null; lastReminderAt: Date | null;
    organizationName: string;
  }>(
    `SELECT t.id AS "offerId", t.title, t."subCity", t."salaryUnit", t."salaryAmountEtb",
            t."monthlySalaryEtb", a.status, a."pipelineStage", a."appliedAt", a."decidedAt",
            a."ownerNote", o.name AS "organizationName",
            (SELECT e.metadata->>'reply' FROM "AuditEvent" e
             WHERE e.action = 'APPLICANT_NOTE_REPLIED_BY_TUTOR'
               AND e.metadata->>'offerId' = t.id
               AND e.metadata->>'tutorTelegramId' = s."telegramId"::text
               AND e.metadata->>'noteAtReply' = a."ownerNote"
             ORDER BY e."createdAt" DESC LIMIT 1) AS "tutorReply",
            p."tutorConfirmedAt", p."ownerConfirmedAt",
            (SELECT max(e."createdAt") FROM "AuditEvent" e
             WHERE e.action = 'PLACEMENT_REMINDER_SENT_BY_TUTOR'
               AND e.metadata->>'offerId' = t.id
               AND e.metadata->>'tutorTelegramId' = s."telegramId"::text) AS "lastReminderAt"
     FROM "OfferApplication" a
     JOIN "TelegramSubscriber" s ON s.id = a."subscriberId"
     JOIN "TutoringOffer" t ON t.id = a."offerId"
     JOIN "Organization" o ON o.id = t."organizationId"
     LEFT JOIN "PlacementOutcome" p ON p."subscriberId" = s.id AND p."offerId" = a."offerId"
     WHERE s."telegramId" = $1
       AND ($2::timestamptz IS NULL OR (a."appliedAt", t.id) < ($2::timestamptz, $3::uuid))
     ORDER BY a."appliedAt" DESC, t.id DESC LIMIT 51`,
    [telegramId, before, beforeOfferId],
  );
  const hasMore = rows.length > 50;
  const applications = hasMore ? rows.slice(0, 50) : rows;
  const last = applications[applications.length - 1];
  const nextCursor = hasMore && last ? { before: new Date(last.appliedAt).toISOString(), beforeOfferId: last.offerId } : null;
  return NextResponse.json({ applications, nextCursor }, { headers: { 'Cache-Control': 'no-store' } });
}, 'mobile-tutor-applications');
