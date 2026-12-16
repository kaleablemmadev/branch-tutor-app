import { withApiErrorHandling } from '@/lib/api-handler';
import { NextResponse } from 'next/server';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { getBusinessAccess } from '@/lib/business-access';

function csvCell(value: unknown): string {
  const raw = value instanceof Date ? value.toISOString()
    : Array.isArray(value) ? value.join('; ')
    : value === null || value === undefined ? ''
    : String(value);
  const safe = /^[=+@-]/.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
}

export const GET = withApiErrorHandling(async (_request: Request, { params }: { params: Promise<{ offerId: string }> }) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  const { offerId } = await params;
  const access = await getBusinessAccess(session.telegramId);
  if (!access || !access.permissions.some((permission) => permission === 'applicants:view' || permission === 'applicants:manage')) {
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }
  const { rows: offer } = await pool.query<{ title: string }>(
    `SELECT t.title FROM "TutoringOffer" t
     WHERE t.id = $1 AND t."organizationId" = $2`,
    [offerId, access.organizationId],
  );
  if (!offer[0]) return NextResponse.json({ error: 'Not found.' }, { status: 404 });

  const { rows } = await pool.query<Record<string, unknown>>(
    `SELECT 'REGISTERED' AS "applicationType", COALESCE(s."firstName", 'Tutor') AS "fullName",
            CASE WHEN a.status = 'ACCEPTED' AND a."phoneRevealedAt" IS NOT NULL THEN s."phoneNumber" ELSE NULL END AS phone,
            s."subCity", s.grades, s.subjects, s.gender, a."pipelineStage" AS stage, a."appliedAt" AS "appliedAt"
     FROM "OfferApplication" a
     JOIN "TelegramSubscriber" s ON s.id = a."subscriberId"
     WHERE a."offerId" = $1
     UNION ALL
     SELECT 'EXTERNAL', a."fullName", a."phoneNumber", a."subCity", a.grades, a.subjects,
            a.gender, a."pipelineStage", a."createdAt"
     FROM "ExternalTutorApplication" a
     WHERE a."offerId" = $1
     ORDER BY "appliedAt" DESC`,
    [offerId],
  );
  const headers = ['applicationType', 'fullName', 'phone', 'subCity', 'grades', 'subjects', 'gender', 'stage', 'appliedAt'];
  const body = '\uFEFF' + [headers.join(','), ...rows.map((row) => headers.map((key) => csvCell(row[key])).join(','))].join('\r\n');
  const filename = `branch-tutor-applicants-${offerId.replace(/[^a-zA-Z0-9_-]/g, '_')}.csv`;
  return new Response(body, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${filename}"`,
      'cache-control': 'no-store',
    },
  });
}, 'applicants-csv');
