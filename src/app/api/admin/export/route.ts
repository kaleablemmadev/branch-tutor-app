import { withApiErrorHandling } from '@/lib/api-handler';
import { NextResponse } from 'next/server';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';

function csvCell(value: unknown): string {
  const raw = value instanceof Date ? value.toISOString()
    : Array.isArray(value) ? value.join('; ')
    : value === null || value === undefined ? ''
    : String(value);
  const safe = /^[=+@-]/.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export const GET = withApiErrorHandling(async (request: Request) => {
  const session = await getSession();
  const adminId = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);
  if (!session || !adminId || Number(session.telegramId) !== adminId) {
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }

  const type = new URL(request.url).searchParams.get('type');
  let filename = '';
  let rows: Record<string, unknown>[] = [];
  if (type === 'businesses') {
    filename = 'branch-tutor-businesses.csv';
    ({ rows } = await pool.query(
      `SELECT name, "telegramUsername", "ownerUsername", status, "postDestination", "createdAt", "verifiedAt"
       FROM "Organization" ORDER BY "createdAt" DESC`,
    ));
  } else if (type === 'tutors') {
    filename = 'branch-tutor-tutors.csv';
    ({ rows } = await pool.query(
      `SELECT "telegramId"::text AS "telegramId", "firstName", username, "subCity", grades, subjects, gender, status, "createdAt"
       FROM "TelegramSubscriber" ORDER BY "createdAt" DESC`,
    ));
  } else if (type === 'parent-requests') {
    filename = 'branch-tutor-parent-requests.csv';
    ({ rows } = await pool.query(
      `SELECT r.id, r."gradeLevel", r."subCity", r.status, r."sessionsPerWeek", r."budgetEtb",
              r."createdAt", r."replacementOfRequestId"
       FROM "ParentRequest" r ORDER BY r."createdAt" DESC`,
    ));
  } else if (type === 'offers') {
    filename = 'branch-tutor-offers.csv';
    ({ rows } = await pool.query(
      `SELECT t.id, t.title, o.name AS "businessName", t.status, t."subCity",
              t."monthlySalaryEtb", t."postedAt"
       FROM "TutoringOffer" t JOIN "Organization" o ON o.id = t."organizationId"
       ORDER BY t."postedAt" DESC`,
    ));
  } else if (type === 'applications') {
    filename = 'branch-tutor-applications.csv';
    ({ rows } = await pool.query(
      `SELECT a."offerId", a."subscriberId", t.title AS "offerTitle", s."telegramId"::text AS "tutorTelegramId",
              a.status, a."pipelineStage", a."appliedAt"
       FROM "OfferApplication" a
       JOIN "TutoringOffer" t ON t.id = a."offerId"
       JOIN "TelegramSubscriber" s ON s.id = a."subscriberId"
       ORDER BY a."appliedAt" DESC`,
    ));
  } else if (type === 'external-applications') {
    filename = 'branch-tutor-external-applications.csv';
    ({ rows } = await pool.query(
      `SELECT a.id, a."fullName", a."phoneNumber", a."subCity", a.grades, a.subjects,
              a.gender, a.experience, a."pipelineStage", a."createdAt",
              t.title AS "offerTitle", o.name AS "businessName"
       FROM "ExternalTutorApplication" a
       JOIN "TutoringOffer" t ON t.id = a."offerId"
       JOIN "Organization" o ON o.id = t."organizationId"
       ORDER BY a."createdAt" DESC`,
    ));
  } else if (type === 'placements') {
    filename = 'branch-tutor-placements.csv';
    ({ rows } = await pool.query(
      `SELECT s."telegramId"::text AS "tutorTelegramId", COALESCE(s."firstName", 'Tutor') AS "tutorName",
              t.title AS "offerTitle", o.name AS "businessName", p."tutorConfirmedAt",
              p."ownerConfirmedAt", p."createdAt"
       FROM "PlacementOutcome" p
       JOIN "TelegramSubscriber" s ON s.id = p."subscriberId"
       JOIN "TutoringOffer" t ON t.id = p."offerId"
       JOIN "Organization" o ON o.id = t."organizationId"
       ORDER BY p."createdAt" DESC`,
    ));
  } else if (type === 'parent-feedback') {
    filename = 'branch-tutor-parent-feedback.csv';
    ({ rows } = await pool.query(
      `SELECT f.id, f.rating, f.category, f.comment, f."createdAt",
              r."gradeLevel", r."subCity", o.name AS "businessName"
       FROM "ParentFeedback" f
       LEFT JOIN "ParentRequest" r ON r.id = f."requestId"
       LEFT JOIN "Assignment" a ON a.id = f."assignmentId"
       LEFT JOIN "Organization" o ON o.id = a."organizationId"
       ORDER BY f."createdAt" DESC`,
    ));
  } else if (type === 'locations') {
    filename = 'branch-tutor-locations.csv';
    ({ rows } = await pool.query(
      `SELECT l.id, l.name, l."subCity", l.status, sf.name AS "seferName", l."createdAt", l."reviewedAt"
       FROM "SpecificLocation" l
       LEFT JOIN "Sefer" sf ON sf.id = l."seferId"
       ORDER BY l."subCity", l.name`,
    ));
  } else if (type === 'audit-events') {
    filename = 'branch-tutor-audit-events.csv';
    ({ rows } = await pool.query(
      `SELECT id, "actorType", action, "entityType", "entityRef", metadata, "createdAt"
       FROM "AuditEvent" ORDER BY "createdAt" DESC LIMIT 10000`,
    ));
  } else {
    return NextResponse.json({ error: 'Unknown export type.' }, { status: 400 });
  }

  const headers = rows.length ? Object.keys(rows[0]) : [];
  const body = '\uFEFF' + [headers.map(csvCell).join(','), ...rows.map((row) => headers.map((key) => csvCell(row[key])).join(','))].join('\r\n');
  return new Response(body, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${filename}"`,
      'cache-control': 'no-store',
    },
  });
}, 'export');
