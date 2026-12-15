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

export async function GET(request: Request) {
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
  } else {
    return NextResponse.json({ error: 'Unknown export type.' }, { status: 400 });
  }

  const headers = rows.length ? Object.keys(rows[0]) : [];
  const body = [headers.map(csvCell).join(','), ...rows.map((row) => headers.map((key) => csvCell(row[key])).join(','))].join('\r\n');
  return new Response(body, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${filename}"`,
      'cache-control': 'no-store',
    },
  });
}
