import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';

export const GET = withApiErrorHandling(async () => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const telegramId = Number(session.telegramId);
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
     ORDER BY a."appliedAt" DESC LIMIT 100`,
    [telegramId],
  );
  return NextResponse.json({ applications: rows }, { headers: { 'Cache-Control': 'no-store' } });
}, 'mobile-tutor-applications');
