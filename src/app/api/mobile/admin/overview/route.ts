import { withApiErrorHandling } from '@/lib/api-handler';
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';

export const GET = withApiErrorHandling(async () => {
  const session = await getSession();
  const adminId = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);
  if (!session || !adminId || Number(session.telegramId) !== adminId) {
    return NextResponse.json({ error: 'Not found.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }

  const [metricsResult, notificationResult, reportsResult, businessesResult, seferResult, verificationResult, tutorAccountsResult, auditResult] = await Promise.all([
    pool.query(`
      SELECT
        (SELECT count(*)::int FROM "TelegramSubscriber") AS tutors,
        (SELECT count(*)::int FROM "TelegramSubscriber" WHERE status = 'ACTIVE') AS "tutorsActive",
        (SELECT count(*)::int FROM "Organization" WHERE status = 'PENDING_APPROVAL') AS "businessesPending",
        (SELECT count(*)::int FROM "Organization" WHERE status = 'ACTIVE') AS "businessesActive",
        (SELECT count(*)::int FROM "TutoringOffer" WHERE status = 'OPEN') AS "offersOpen",
        ((SELECT count(*)::int FROM "OfferApplication" WHERE status = 'PENDING') +
         (SELECT count(*)::int FROM "ExternalTutorApplication" WHERE "pipelineStage" IN ('NEW','REVIEWING','SHORTLISTED'))) AS "applicationsPending",
        (SELECT count(*)::int FROM "ParentRequest" WHERE "createdAt" > now() - interval '7 days') AS "requestsThisWeek"
    `),
    pool.query(`
      SELECT
        count(*) FILTER (WHERE status = 'QUEUED')::int AS queued,
        count(*) FILTER (WHERE status = 'SENT' AND "sentAt" >= current_date)::int AS "sentToday",
        count(*) FILTER (WHERE status = 'ANSWERED' AND "answeredAt" >= current_date)::int AS "answeredToday",
        count(*) FILTER (WHERE status = 'QUEUED' AND "createdAt" < now() - interval '15 minutes')::int AS "staleQueued"
      FROM "AppNotification"
    `),
    pool.query(`
      SELECT r.id, r.reason, r."createdAt", o.name AS "orgName", t.title AS "offerTitle"
      FROM "Report" r
      LEFT JOIN "TutoringOffer" t ON t.id = r."offerId"
      LEFT JOIN "Organization" o ON o.id = r."organizationId"
      WHERE r.status = 'OPEN' ORDER BY r."createdAt" DESC LIMIT 8
    `),
    pool.query(`
      SELECT o.id, o.name, o."createdAt", o."telegramUsername", o."ownerUsername",
             o."postDestination", o."postTemplate",
             (SELECT max(e."createdAt") FROM "AuditEvent" e
              WHERE e.action = 'BUSINESS_APPROVAL_REMINDER_SENT' AND e."entityRef" = o."auditRef") AS "lastReminderAt"
      FROM "Organization" o WHERE o.status = 'PENDING_APPROVAL'
      ORDER BY o."createdAt" ASC LIMIT 12
    `),
    pool.query(`
      SELECT id, name, "subCity", "createdAt" FROM "Sefer"
      WHERE status = 'PENDING' ORDER BY "createdAt" ASC LIMIT 8
    `),
    pool.query(`
      SELECT id, name, "verifiedAt" IS NOT NULL AS verified FROM "Organization"
      WHERE status IN ('ACTIVE','TRIAL') ORDER BY "createdAt" DESC LIMIT 12
    `),
    pool.query(`
      SELECT id, COALESCE(NULLIF("firstName", ''), 'Tutor') AS name, username, "subCity",
             status::text AS status, "createdAt"
      FROM "TelegramSubscriber" WHERE status IN ('ACTIVE','PAUSED')
      ORDER BY CASE WHEN status = 'PAUSED' THEN 0 ELSE 1 END, "createdAt" DESC LIMIT 40
    `),
    pool.query(`
      SELECT action, "actorType", "entityType", "createdAt"
      FROM "AuditEvent" ORDER BY "createdAt" DESC LIMIT 8
    `),
  ]);

  return NextResponse.json({
    metrics: metricsResult.rows[0],
    notifications: notificationResult.rows[0],
    reports: reportsResult.rows,
    pendingBusinesses: businessesResult.rows,
    seferProposals: seferResult.rows,
    businessesForVerification: verificationResult.rows,
    tutorAccounts: tutorAccountsResult.rows,
    audit: auditResult.rows,
  }, { headers: { 'Cache-Control': 'no-store' } });
}, 'mobile-admin-overview');
