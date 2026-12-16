import { Suspense } from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { setBusinessVerified, setReportStatus, rejectBusinessLeaveRequest, approveBusinessLeaveRequest, setSeferStatus, approveBusinessSignup, rejectBusinessSignup, setTutorAccountStatus, bulkSetReportStatus, activateBusinessSubscription, sendPendingBusinessReminder } from './actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DEFAULT_OFFER_TEMPLATE } from '@/lib/offer-template';

const ADMIN_ID = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);

async function AdminContent({ searchParams }: { searchParams: Promise<{ q?: string; kind?: string; tab?: string }> }) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/admin');
  // Only the admin account sees this page. Everyone else gets a plain 404.
  if (!ADMIN_ID || Number(session.telegramId) !== ADMIN_ID) notFound();
  const params = await searchParams;
  const term = String(params.q ?? '').trim().slice(0, 80);
  const searchKinds = ['Business', 'Tutor', 'Parent', 'Parent request', 'Offer', 'Application', 'External application', 'Sefer', 'Specific location', 'Parent feedback', 'Audit event'];
  const kindFilter = searchKinds.includes(params.kind ?? '') ? params.kind! : 'ALL';
  const tab = ['overview', 'businesses', 'tutors', 'feedback', 'reports', 'operations'].includes(params.tab ?? '') ? params.tab! : 'overview';

  // Four bounded batches keep the admin dashboard from paying for 16 sequential
  // database round trips while avoiding an unbounded burst against the shared pool.
  const [metricsResult, dailyResult, notificationHealthResult, tutorAccountsResult] = await Promise.all([
    pool.query<Record<string, number>>( `
      SELECT
        (SELECT count(*)::int FROM "TelegramSubscriber") AS tutors,
        (SELECT count(*)::int FROM "TelegramSubscriber" WHERE status = 'ACTIVE') AS "tutorsActive",
        (SELECT count(*)::int FROM "TelegramSubscriber" WHERE "phoneNumber" IS NOT NULL) AS "tutorsWithPhone",
        (SELECT count(*)::int FROM "Organization" WHERE status = 'PENDING_APPROVAL') AS "businessesPending",
        (SELECT count(*)::int FROM "Organization" WHERE status = 'ACTIVE') AS "businessesActive",
        (SELECT count(*)::int FROM "Organization" WHERE status = 'TRIAL') AS "businessesTrial",
        (SELECT count(*)::int FROM "TutoringOffer" WHERE status = 'OPEN') AS "offersOpen",
        (SELECT count(*)::int FROM "TutoringOffer" WHERE "postedAt" > now() - interval '7 days') AS "offersThisWeek",
        ((SELECT count(*)::int FROM "OfferApplication" WHERE "appliedAt" > now() - interval '7 days') +
         (SELECT count(*)::int FROM "ExternalTutorApplication" WHERE "createdAt" > now() - interval '7 days')) AS "applicationsThisWeek",
        ((SELECT count(*)::int FROM "OfferApplication" WHERE status = 'PENDING') +
         (SELECT count(*)::int FROM "ExternalTutorApplication" WHERE "pipelineStage" IN ('NEW','REVIEWING','SHORTLISTED'))) AS "applicationsPending",
        ((SELECT count(*)::int FROM "OfferApplication" WHERE status = 'ACCEPTED') +
         (SELECT count(*)::int FROM "ExternalTutorApplication" WHERE "pipelineStage" = 'ACCEPTED')) AS "applicationsAccepted",
        (SELECT count(*)::int FROM "ExternalTutorApplication" WHERE "createdAt" > now() - interval '7 days') AS "externalApplicationsThisWeek",
        (SELECT count(*)::int FROM "ExternalTutorApplication") AS "externalApplicationsTotal",
        (SELECT count(*)::int FROM "ParentRequest" WHERE "createdAt" > now() - interval '7 days') AS "requestsThisWeek"
    `),
    pool.query<{ day: string; applications: number }>(`
      SELECT to_char(d::date, 'DD Mon') AS day,
             ((SELECT count(*)::int FROM "OfferApplication" a WHERE a."appliedAt"::date = d::date) +
              (SELECT count(*)::int FROM "ExternalTutorApplication" a WHERE a."createdAt"::date = d::date)) AS applications
      FROM generate_series(current_date - 6, current_date, interval '1 day') AS d
      ORDER BY d
    `),
    pool.query<{
      queued: number; sentToday: number; answeredToday: number; oldestQueuedAt: Date | null;
      staleQueued: number;
    }>(`
      SELECT
        count(*) FILTER (WHERE status = 'QUEUED')::int AS queued,
        count(*) FILTER (WHERE status = 'SENT' AND "sentAt" >= current_date)::int AS "sentToday",
        count(*) FILTER (WHERE status = 'ANSWERED' AND "answeredAt" >= current_date)::int AS "answeredToday",
        min("createdAt") FILTER (WHERE status = 'QUEUED') AS "oldestQueuedAt",
        count(*) FILTER (WHERE status = 'QUEUED' AND "createdAt" < now() - interval '15 minutes')::int AS "staleQueued"
      FROM "AppNotification"
    `),
    pool.query<{
      id: string; name: string; username: string | null; subCity: string | null; status: string; createdAt: Date;
    }>(`
      SELECT id, COALESCE(NULLIF("firstName", ''), 'Tutor') AS name, username, "subCity",
             status::text AS status, "createdAt"
      FROM "TelegramSubscriber"
      WHERE status IN ('ACTIVE', 'PAUSED')
      ORDER BY CASE WHEN status = 'PAUSED' THEN 0 ELSE 1 END, "createdAt" DESC
      LIMIT 40
    `),
  ]);
  const m = metricsResult.rows[0];
  const daily = dailyResult.rows;
  const notificationHealth = notificationHealthResult.rows;
  const tutorAccounts = tutorAccountsResult.rows;
  // The metrics query already provides these counts. A second health query was redundant.
  const systemHealth = [{
    databaseOk: true,
    subscribers: m.tutors,
    organizations: m.businessesActive + m.businessesTrial,
    openOffers: m.offersOpen,
  }];

  const [subscriptionTargetsResult, businessesResult, reportsResult, leaveRequestsResult] = await Promise.all([
    pool.query<{
      id: string; name: string; businessStatus: string; plan: string | null;
      priceEtb: number | null; endsAt: Date | null; subscriptionStatus: string | null;
    }>(`
      SELECT o.id, o.name, o.status AS "businessStatus",
             current.plan, current."priceEtb", current."endsAt", current.status AS "subscriptionStatus"
      FROM "Organization" o
      LEFT JOIN LATERAL (
        SELECT plan, "priceEtb", "endsAt", status
        FROM "Subscription" WHERE "organizationId" = o.id
        ORDER BY "startsAt" DESC LIMIT 1
      ) current ON true
      WHERE o.status IN ('ACTIVE', 'TRIAL')
      ORDER BY o.name LIMIT 50
    `),
    pool.query<{ id: string; name: string; verified: boolean }>(
      `SELECT id, name, "verifiedAt" IS NOT NULL AS verified FROM "Organization"
       WHERE status IN ('ACTIVE','TRIAL') ORDER BY "createdAt" DESC LIMIT 50`,
    ),
    pool.query<{ id: string; reason: string; createdAt: Date; orgName: string | null; offerTitle: string | null }>(
      `SELECT r.id, r.reason, r."createdAt", o.name AS "orgName", t.title AS "offerTitle"
       FROM "Report" r
       LEFT JOIN "TutoringOffer" t ON t.id = r."offerId"
       LEFT JOIN "Organization" o ON o.id = r."organizationId"
       WHERE r.status = 'OPEN' ORDER BY r."createdAt" DESC LIMIT 50`,
    ),
    pool.query<{ id: string; name: string; telegramUsername: string; reasonCode: string; reasonText: string | null; requestedAt: Date }>(
      `SELECT r.id, o.name, o."telegramUsername", r."reasonCode", r."reasonText", r."requestedAt"
       FROM "LeaveRequest" r JOIN "Organization" o ON o.id = r."organizationId"
       WHERE r.status = 'PENDING' ORDER BY r."requestedAt" ASC LIMIT 30`,
    ),
  ]);
  const subscriptionTargets = subscriptionTargetsResult.rows;
  const businesses = businessesResult.rows;
  const reports = reportsResult.rows;
  const leaveRequests = leaveRequestsResult.rows;

  const [seferProposalsResult, parentFeedbackResult, replacementRequestsResult, auditEventsResult] = await Promise.all([
    pool.query<{ id: string; name: string; subCity: string; proposedByTelegramId: string | null }>(`
      SELECT id, name, "subCity", "proposedByTelegramId"::text AS "proposedByTelegramId"
      FROM "Sefer" WHERE status = 'PENDING' ORDER BY name LIMIT 50
    `),
    pool.query<{ id: string; rating: number; category: string; comment: string | null; createdAt: Date; agencyName: string; gradeLevel: string; subCity: string }>(`
      SELECT f.id, f.rating, f.category, f.comment, f."createdAt", o.name AS "agencyName", r."gradeLevel", r."subCity"
      FROM "ParentFeedback" f
      JOIN "Assignment" a ON a.id = f."assignmentId"
      JOIN "Organization" o ON o.id = a."organizationId"
      JOIN "ParentRequest" r ON r.id = f."requestId"
      ORDER BY f."createdAt" DESC LIMIT 30
    `),
    pool.query<{ id: string; gradeLevel: string; subCity: string; status: string; createdAt: Date; originalGrade: string }>(`
      SELECT r.id, r."gradeLevel", r."subCity", r.status, r."createdAt", original."gradeLevel" AS "originalGrade"
      FROM "ParentRequest" r JOIN "ParentRequest" original ON original.id = r."replacementOfRequestId"
      ORDER BY r."createdAt" DESC LIMIT 30
    `),
    pool.query<{ createdAt: Date; actorType: string; action: string; entityType: string | null }>(`
      SELECT "createdAt", "actorType", action, "entityType"
      FROM "AuditEvent" ORDER BY "createdAt" DESC LIMIT 30
    `),
  ]);
  const seferProposals = seferProposalsResult.rows;
  const parentFeedback = parentFeedbackResult.rows;
  const replacementRequests = replacementRequestsResult.rows;
  const auditEvents = auditEventsResult.rows;

  const searchResultsQuery = term.length >= 2 ? pool.query<{ kind: string; id: string; label: string; detail: string }>(
    `SELECT * FROM (
       SELECT 'Business'::text AS kind, o.id, o.name AS label, o.status AS detail
       FROM "Organization" o WHERE o.name ILIKE $1 OR o."telegramUsername" ILIKE $1
       UNION ALL
       SELECT 'Tutor', s.id, COALESCE(s."firstName", 'Tutor'), s.status::text
       FROM "TelegramSubscriber" s WHERE COALESCE(s."firstName",'') ILIKE $1 OR COALESCE(s.username,'') ILIKE $1
       UNION ALL
       SELECT 'Parent', p.id, COALESCE(p."contactHandle", p."telegramUsername", 'Parent'), 'parent account'
       FROM "Parent" p WHERE COALESCE(p."contactHandle",'') ILIKE $1 OR COALESCE(p."telegramUsername",'') ILIKE $1 OR COALESCE(p."contactName",'') ILIKE $1
       UNION ALL
       SELECT 'Parent request', r.id, r."gradeLevel" || ' · ' || r."subCity", r.status
       FROM "ParentRequest" r WHERE r."gradeLevel" ILIKE $1 OR r."subCity" ILIKE $1 OR r.id ILIKE $1 OR COALESCE(r."childName",'') ILIKE $1 OR COALESCE(r."locationDetail",'') ILIKE $1
       UNION ALL
       SELECT 'Offer', t.id, t.title, t.status
       FROM "TutoringOffer" t WHERE t.title ILIKE $1 OR t.id ILIKE $1 OR t."subCity" ILIKE $1
       UNION ALL
       SELECT 'Application', a."offerId" || ':' || s.id, COALESCE(NULLIF(s."firstName", ''), 'Tutor') || ' · ' || t.title,
              a.status || ' · ' || a."pipelineStage"
       FROM "OfferApplication" a
       JOIN "TelegramSubscriber" s ON s.id = a."subscriberId"
       JOIN "TutoringOffer" t ON t.id = a."offerId"
       WHERE COALESCE(s."firstName",'') ILIKE $1 OR COALESCE(s.username,'') ILIKE $1
          OR t.title ILIKE $1 OR s."telegramId"::text ILIKE $1
       UNION ALL
       SELECT 'External application', a.id, a."fullName" || ' · ' || t.title, a."pipelineStage"
       FROM "ExternalTutorApplication" a
       JOIN "TutoringOffer" t ON t.id = a."offerId"
       WHERE a."fullName" ILIKE $1 OR a."phoneNumber" ILIKE $1 OR t.title ILIKE $1
       UNION ALL
       SELECT 'Sefer', sf.id, sf.name, sf.status || ' · ' || sf."subCity"
       FROM "Sefer" sf WHERE sf.name ILIKE $1 OR sf."subCity" ILIKE $1 OR sf.id ILIKE $1
       UNION ALL
       SELECT 'Specific location', l.id, l.name, l.status || ' · ' || COALESCE(l."subCity", '')
       FROM "SpecificLocation" l WHERE l.name ILIKE $1 OR COALESCE(l."subCity",'') ILIKE $1 OR l.id ILIKE $1
       UNION ALL
       SELECT 'Parent feedback', f.id, o.name || ' · ' || r."gradeLevel" || ' · ' || r."subCity",
              f.rating::text || '/5 · ' || f.category
       FROM "ParentFeedback" f
       JOIN "Assignment" a ON a.id = f."assignmentId"
       JOIN "Organization" o ON o.id = a."organizationId"
       JOIN "ParentRequest" r ON r.id = f."requestId"
       WHERE COALESCE(f.comment,'') ILIKE $1 OR f.category ILIKE $1
          OR o.name ILIKE $1 OR r."gradeLevel" ILIKE $1 OR r."subCity" ILIKE $1
       UNION ALL
       SELECT 'Audit event', e.id::text, e.action, e."actorType" || ' · ' || COALESCE(e."entityType",'event')
       FROM "AuditEvent" e
       WHERE e.action ILIKE $1 OR COALESCE(e."entityType",'') ILIKE $1 OR e.metadata::text ILIKE $1
     ) results WHERE ($2 = 'ALL' OR kind = $2) ORDER BY kind, label LIMIT 60`,
    [`%${term}%`, kindFilter],
  ) : Promise.resolve({ rows: [] as { kind: string; id: string; label: string; detail: string }[] });

  const [pendingBusinessesResult, searchResultsResult, staleOffersResult, cleanupResult] = await Promise.all([
    pool.query<{ id: string; name: string; telegramUsername: string; ownerUsername: string | null; createdAt: Date; postDestination: string; postTemplate: string | null; lastReminderAt: Date | null }>(`
      SELECT o.id, o.name, o."telegramUsername", o."ownerUsername", o."createdAt", o."postDestination", o."postTemplate",
        (SELECT max(e."createdAt") FROM "AuditEvent" e
         WHERE e.action = 'BUSINESS_APPROVAL_REMINDER_SENT' AND e."entityRef" = o."auditRef") AS "lastReminderAt"
      FROM "Organization" o WHERE o.status = 'PENDING_APPROVAL' ORDER BY o."createdAt" ASC LIMIT 30
    `),
    searchResultsQuery,
    pool.query<{ title: string; subCity: string; postedAt: Date }>(`
      SELECT title, "subCity", "postedAt" FROM "TutoringOffer"
      WHERE status = 'OPEN' AND "postedAt" < now() - interval '30 days'
      ORDER BY "postedAt" ASC LIMIT 10
    `),
    pool.query<{ staleOffers: number; quietTutors: number }>(`
      SELECT
        (SELECT count(*)::int FROM "TutoringOffer" WHERE status = 'OPEN' AND "postedAt" < now() - interval '30 days') AS "staleOffers",
        (SELECT count(*)::int FROM "TelegramSubscriber" s
           WHERE s."createdAt" < now() - interval '90 days'
             AND NOT EXISTS (SELECT 1 FROM "OfferApplication" a WHERE a."subscriberId" = s.id AND a."appliedAt" > now() - interval '90 days')) AS "quietTutors"
    `),
  ]);
  const pendingBusinesses = pendingBusinessesResult.rows;
  const searchResults = searchResultsResult.rows;
  const staleOffers = staleOffersResult.rows;
  const cleanup = cleanupResult.rows[0];

  const maxDaily = Math.max(1, ...daily.map((d) => d.applications));

  // Stale-offer and quiet-tutor lists are review-only; no cleanup runs automatically.

  const tiles: [string, number][] = [
    ['Tutors', m.tutors], ['Active tutors', m.tutorsActive], ['Tutors with phone', m.tutorsWithPhone],
    ['Businesses pending approval', m.businessesPending], ['Active businesses', m.businessesActive], ['Trial businesses', m.businessesTrial],
    ['Open offers', m.offersOpen], ['Offers this week', m.offersThisWeek], ['Applications this week', m.applicationsThisWeek],
    ['External applications this week', m.externalApplicationsThisWeek], ['External applications total', m.externalApplicationsTotal],
    ['Applications awaiting review', m.applicationsPending], ['Accepted applications', m.applicationsAccepted], ['Parent requests this week', m.requestsThisWeek],
    ['Pending leave requests', leaveRequests.length], ['Pending sefer proposals', seferProposals.length],
    ['Parent feedback records', parentFeedback.length], ['Replacement requests', replacementRequests.length],
  ];

  return (
    <main className="wide space-y-6">
      <div>
        <p className="text-sm font-medium text-primary">Admin</p>
        <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">Manage approvals, account departures, reports, and operational reviews.</p>
        <div className="mt-4 flex flex-wrap gap-3 text-sm">
          <a className="text-primary underline" href="/api/admin/export?type=businesses">Export businesses</a>
          <a className="text-primary underline" href="/api/admin/export?type=tutors">Export tutors</a>
          <a className="text-primary underline" href="/admin/outbox">Outbound message delivery</a>
          <a className="text-primary underline" href="/api/admin/export?type=parent-requests">Export parent requests</a>
          <a className="text-primary underline" href="/api/admin/export?type=offers">Export offers</a>
          <a className="text-primary underline" href="/api/admin/export?type=applications">Export applications</a>
          <a className="text-primary underline" href="/api/admin/export?type=external-applications">Export external applications</a>
          <a className="text-primary underline" href="/api/admin/export?type=placements">Export placements</a>
          <a className="text-primary underline" href="/api/admin/export?type=parent-feedback">Export parent feedback</a>
          <a className="text-primary underline" href="/api/admin/export?type=locations">Export locations</a>
          <a className="text-primary underline" href="/api/admin/export?type=audit-events">Export audit events</a>
        </div>
      </div>
      <nav aria-label="Admin sections" className="flex flex-wrap gap-2">
        <Link key="overview" href="/admin?tab=overview" className={tab === 'overview' ? 'rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground' : 'rounded-full border bg-background px-4 py-2 text-sm font-medium hover:bg-muted'}>Overview</Link>
        <Link key="businesses" href="/admin?tab=businesses" className={tab === 'businesses' ? 'rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground' : 'rounded-full border bg-background px-4 py-2 text-sm font-medium hover:bg-muted'}>Businesses{(pendingBusinesses.length + leaveRequests.length) ? ` (${pendingBusinesses.length + leaveRequests.length})` : ''}</Link>
        <Link key="tutors" href="/admin?tab=tutors" className={tab === 'tutors' ? 'rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground' : 'rounded-full border bg-background px-4 py-2 text-sm font-medium hover:bg-muted'}>Tutors & sefers</Link>
        <Link key="feedback" href="/admin?tab=feedback" className={tab === 'feedback' ? 'rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground' : 'rounded-full border bg-background px-4 py-2 text-sm font-medium hover:bg-muted'}>Feedback</Link>
        <Link key="reports" href="/admin?tab=reports" className={tab === 'reports' ? 'rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground' : 'rounded-full border bg-background px-4 py-2 text-sm font-medium hover:bg-muted'}>Reports</Link>
        <Link key="operations" href="/admin?tab=operations" className={tab === 'operations' ? 'rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground' : 'rounded-full border bg-background px-4 py-2 text-sm font-medium hover:bg-muted'}>Operations</Link>
      </nav>
      {tab === 'overview' ? (<>
      <Card><CardContent className="space-y-3 p-5">
        <div><p className="font-semibold">Global search</p><p className="text-sm text-muted-foreground">Search businesses, tutors, parents, requests, offers, applications, locations and audit events. Narrow results by record type.</p></div>
        <form method="get" className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_190px_auto]"><input name="q" defaultValue={term} minLength={2} maxLength={80} placeholder="Name, username, grade, sub-city, or ID" className="h-10 min-w-0 flex-1 rounded-lg border bg-background px-3 text-sm"/><select name="kind" defaultValue={kindFilter} aria-label="Filter search result type" className="h-10 rounded-lg border bg-background px-3 text-sm"><option value="ALL">All record types</option>{searchKinds.map((kind) => <option key={kind} value={kind}>{kind}</option>)}</select><Button type="submit" size="sm">Search</Button></form>
        {term.length >= 2 ? <ul className="divide-y">{searchResults.length ? searchResults.map((r) => <li key={r.kind + r.id} className="flex items-center justify-between gap-3 py-2"><div className="min-w-0"><p className="truncate text-sm font-medium">{r.label}</p><p className="text-xs text-muted-foreground">{r.kind} · {r.detail}</p></div><span className="max-w-28 truncate text-[11px] text-muted-foreground">{r.id}</span></li>) : <li className="py-3 text-sm text-muted-foreground">No matches.</li>}</ul> : null}
      </CardContent></Card>
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(([label, value]) => (
          <Card key={label} className="rise"><CardContent className="p-4">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{value.toLocaleString()}</p>
          </CardContent></Card>
        ))}
      </section>
      <section className="grid gap-4 md:grid-cols-2">
        <Card><CardContent className="space-y-3 p-5">
          <div><p className="font-semibold">System health</p><p className="text-sm text-muted-foreground">Live read-only checks against the production database.</p></div>
          <div className="flex items-center justify-between text-sm"><span>Database query</span><span className="font-medium text-emerald-700">{systemHealth[0]?.databaseOk ? 'Responding' : 'Unavailable'}</span></div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-muted/50 p-3"><p className="text-xl font-semibold tabular-nums">{systemHealth[0]?.subscribers ?? 0}</p><p className="text-xs text-muted-foreground">Tutors</p></div>
            <div className="rounded-lg bg-muted/50 p-3"><p className="text-xl font-semibold tabular-nums">{systemHealth[0]?.organizations ?? 0}</p><p className="text-xs text-muted-foreground">Businesses</p></div>
            <div className="rounded-lg bg-muted/50 p-3"><p className="text-xl font-semibold tabular-nums">{systemHealth[0]?.openOffers ?? 0}</p><p className="text-xs text-muted-foreground">Open offers</p></div>
          </div>
        </CardContent></Card>
        <Card><CardContent className="space-y-3 p-5">
          <div><p className="font-semibold">Notification queue</p><p className="text-sm text-muted-foreground">Queue health from the app notification records. This does not represent Telegram delivery failures.</p></div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-muted/50 p-3"><p className="text-xl font-semibold tabular-nums">{notificationHealth[0]?.queued ?? 0}</p><p className="text-xs text-muted-foreground">Queued</p></div>
            <div className="rounded-lg bg-muted/50 p-3"><p className="text-xl font-semibold tabular-nums">{notificationHealth[0]?.sentToday ?? 0}</p><p className="text-xs text-muted-foreground">Sent today</p></div>
            <div className="rounded-lg bg-muted/50 p-3"><p className="text-xl font-semibold tabular-nums">{notificationHealth[0]?.answeredToday ?? 0}</p><p className="text-xs text-muted-foreground">Answered today</p></div>
          </div>
          <p className={`text-sm ${(notificationHealth[0]?.staleQueued ?? 0) > 0 ? 'font-medium text-amber-700' : 'text-muted-foreground'}`}>{notificationHealth[0]?.staleQueued ?? 0} queued notifications older than 15 minutes{notificationHealth[0]?.oldestQueuedAt ? ` · oldest ${new Date(notificationHealth[0].oldestQueuedAt).toLocaleString('en-GB')}` : ''}.</p>
        </CardContent></Card>
      </section>
      </>) : null}
      {tab === 'tutors' ? (<>
      <Card><CardContent className="space-y-4 p-6">
        <div><p className="font-semibold">Tutor account controls</p><p className="text-sm text-muted-foreground">Pause or reactivate a tutor account. Stopped accounts cannot be changed here. Every change is recorded in the admin audit history.</p></div>
        <ul className="divide-y">
          {tutorAccounts.map((tutor) => <li key={tutor.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0"><p className="font-medium">{tutor.name}{tutor.username ? ` · @${tutor.username}` : ''}</p><p className="text-xs text-muted-foreground">{tutor.subCity ?? 'Location not set'} · {tutor.status.toLowerCase()} · Joined {new Date(tutor.createdAt).toLocaleDateString('en-GB')}</p></div>
            <form action={setTutorAccountStatus} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="tutorId" value={tutor.id}/>
              <input type="hidden" name="status" value={tutor.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE'}/>
              {tutor.status === 'ACTIVE' ? <input name="reason" required minLength={5} maxLength={250} placeholder="Reason for pause" aria-label={`Reason for pausing ${tutor.name}`} className="h-9 w-40 rounded-lg border bg-background px-2 text-xs"/> : null}
              <Button type="submit" size="sm" variant={tutor.status === 'ACTIVE' ? 'outline' : 'default'}>{tutor.status === 'ACTIVE' ? 'Pause account' : 'Reactivate'}</Button>
            </form>
          </li>)}
          {!tutorAccounts.length ? <li className="py-3 text-sm text-muted-foreground">No tutor accounts found.</li> : null}
        </ul>
      </CardContent></Card>
      </>) : null}
      {tab === 'operations' ? (<>
        <Card><CardContent className="flex flex-wrap items-center justify-between gap-3 p-5"><div><p className="font-semibold">Records</p><p className="text-sm text-muted-foreground">Paused offers, feedback and the audit log.</p></div><Link href="/admin/records" className="rounded-full border px-4 py-2 text-sm font-medium hover:bg-muted">Open</Link></CardContent></Card>
        <Card><CardContent className="flex flex-wrap items-center justify-between gap-3 p-5"><div><p className="font-semibold">Parents</p><p className="text-sm text-muted-foreground">Search parents and see their requests and placements.</p></div><Link href="/admin/parents" className="rounded-full border px-4 py-2 text-sm font-medium hover:bg-muted">Open</Link></CardContent></Card>
        <Card><CardContent className="flex flex-wrap items-center justify-between gap-3 p-5"><div><p className="font-semibold">Direct offers</p><p className="text-sm text-muted-foreground">Post NextTutor offers and close them.</p></div><Link href="/admin/direct-offers" className="rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted">Open</Link></CardContent></Card>
        <Card><CardContent className="flex flex-wrap items-center justify-between gap-3 p-5"><div><p className="font-semibold">Broadcast message</p><p className="text-sm text-muted-foreground">Send one message to businesses, tutors, parents or everyone.</p></div><Link href="/admin/broadcast" className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Compose</Link></CardContent></Card>
      <Card><CardContent className="space-y-4 p-5">
        <p className="font-semibold">Clean-up review</p>
        <p className="text-sm text-muted-foreground">{cleanup.staleOffers} open offers older than 30 days. {cleanup.quietTutors} tutors registered over 90 days ago with no application in 90 days. Review these and close or follow up. Nothing is removed automatically.</p>
        {staleOffers.length ? (
          <ul className="divide-y text-sm">
            {staleOffers.map((o) => (
              <li key={`${o.title}-${o.postedAt}`} className="flex justify-between gap-3 py-2">
                <span>{o.title}</span>
                <span className="text-muted-foreground">{o.subCity} · {new Date(o.postedAt).toLocaleDateString('en-GB')}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent></Card>
      </>) : null}
      {tab === 'overview' ? (<>
      <Card><CardContent className="space-y-4 p-5">
        <p className="font-semibold">Applications, last 7 days</p>
        <div className="flex h-40 items-end gap-3">
          {daily.map((d) => (
            <div key={d.day} className="flex flex-1 flex-col items-center gap-2">
              <span className="text-xs tabular-nums text-muted-foreground">{d.applications}</span>
              <div className="w-full rounded-t-lg bg-gradient-to-t from-emerald-600 to-teal-400 transition-all" style={{ height: `${(d.applications / maxDaily) * 100}%`, minHeight: 4 }} />
              <span className="text-[11px] text-muted-foreground">{d.day}</span>
            </div>
          ))}
        </div>
      </CardContent></Card>
      </>) : null}
      {tab === 'businesses' ? (<>
      <Card><CardContent className="space-y-4 p-6">
        <div><p className="font-semibold">Business subscriptions</p><p className="text-sm text-muted-foreground">Activate or renew a 30-day plan after confirming manual payment. NORMAL costs 2,500 ETB; PREMIUM costs 4,000 ETB. A new plan expires the previous active subscription and resets premium usage.</p></div>
        {subscriptionTargets.length ? <ul className="divide-y">{subscriptionTargets.map((business) => {
          const currentActive = business.subscriptionStatus === 'ACTIVE' && business.endsAt && new Date(business.endsAt).getTime() > Date.now();
          return <li key={business.id} className="space-y-2 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><p className="font-medium">{business.name}</p><p className="text-xs text-muted-foreground">{business.businessStatus.toLowerCase()} business · {currentActive ? `${business.plan} active until ${new Date(business.endsAt!).toLocaleDateString('en-GB')}` : 'No active paid plan'}</p></div>
              {business.plan ? <span className="text-xs text-muted-foreground">Last plan: {business.plan} · {Number(business.priceEtb ?? 0).toLocaleString()} ETB</span> : null}
            </div>
            <form action={activateBusinessSubscription} className="space-y-2 rounded-lg border p-3">
              <input type="hidden" name="organizationId" value={business.id}/>
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs font-medium" htmlFor={`subscription-plan-${business.id}`}>Plan</label>
                <select id={`subscription-plan-${business.id}`} name="plan" defaultValue="NORMAL" className="h-9 rounded-lg border bg-background px-2 text-sm">
                  <option value="NORMAL">NORMAL · 2,500 ETB / 30 days</option>
                  <option value="PREMIUM">PREMIUM · 4,000 ETB / 30 days</option>
                </select>
                <input name="paymentReference" maxLength={100} placeholder="Payment reference (optional)" className="h-9 min-w-0 flex-1 rounded-lg border bg-background px-2 text-xs"/>
              </div>
              <label className="flex items-start gap-2 text-xs"><input type="checkbox" name="paymentConfirmed" value="yes" required className="mt-0.5"/> I confirm the business has paid the full amount for this plan.</label>
              <Button type="submit" size="sm">Confirm payment and activate</Button>
            </form>
          </li>;
        })}</ul> : <p className="text-sm text-muted-foreground">No active or trial businesses found.</p>}
      </CardContent></Card>
      </>) : null}
      {tab === 'businesses' ? (<>
      <Card><CardContent className="space-y-4 p-6">
        <div>
          <p className="font-semibold">Business verification</p>
          <p className="text-sm text-muted-foreground">Verified businesses show a badge on their offers.</p>
        </div>
        <ul className="divide-y">
          {businesses.length === 0 ? <li className="py-3 text-sm text-muted-foreground">No active businesses yet.</li> : null}
          {businesses.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-3 py-3">
              <span className="text-sm font-medium">{b.name} {b.verified ? <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800">Verified</span> : null}</span>
              <form action={setBusinessVerified}>
                <input type="hidden" name="orgId" value={b.id} />
                <input type="hidden" name="verify" value={b.verified ? '0' : '1'} />
                <Button type="submit" size="sm" variant={b.verified ? 'outline' : 'default'}>{b.verified ? 'Remove badge' : 'Verify'}</Button>
              </form>
            </li>
          ))}
        </ul>
      </CardContent></Card>

      </>) : null}
      {tab === 'businesses' ? (<>
      <Card><CardContent className="space-y-4 p-6">
        <div><p className="font-semibold">Business signups awaiting approval</p><p className="text-sm text-muted-foreground">Review the sample offer, configure its reusable posting template, then approve or reject the business here.</p></div>
        {pendingBusinesses.length ? <ul className="divide-y">{pendingBusinesses.map((b) => <li key={b.id} className="space-y-3 py-4"><div><p className="font-medium">{b.name} · @{b.telegramUsername}</p><p className="text-xs text-muted-foreground">Owner: {b.ownerUsername ? '@' + b.ownerUsername : 'Not listed'} · {b.postDestination} · Submitted {new Date(b.createdAt).toLocaleDateString('en-GB')}</p></div><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted-foreground">{b.lastReminderAt ? `Last reminder: ${new Date(b.lastReminderAt).toLocaleString('en-GB')}` : 'No reminder sent yet'}</p>{!b.lastReminderAt || Date.now() - new Date(b.lastReminderAt).getTime() >= 24 * 60 * 60 * 1000 ? <form action={sendPendingBusinessReminder}><input type="hidden" name="orgId" value={b.id}/><Button type="submit" size="sm" variant="outline">Send review reminder</Button></form> : <span className="text-xs text-muted-foreground">Reminder cooldown active</span>}</div>{b.postTemplate ? <details className="rounded-lg bg-muted/40 p-3"><summary className="cursor-pointer text-xs font-medium">View sample offer</summary><p className="mt-2 whitespace-pre-wrap text-xs">{b.postTemplate}</p></details> : null}<form action={approveBusinessSignup} className="space-y-2 rounded-lg border p-3"><input type="hidden" name="orgId" value={b.id}/><label htmlFor={`template-${b.id}`} className="text-xs font-medium">Offer posting template</label><textarea id={`template-${b.id}`} name="template" required maxLength={4000} rows={10} defaultValue={DEFAULT_OFFER_TEMPLATE} className="w-full rounded-lg border bg-background p-3 font-mono text-xs"/><p className="text-xs text-muted-foreground">Supported placeholders: {'{TITLE}'}, {'{SUBJECT}'}, {'{GRADES}'}, {'{SUB_CITY}'}, {'{LOCATION}'}, {'{SESSIONS_PER_WEEK}'}, {'{HOURS_PER_SESSION}'}, {'{MONTHLY_SALARY}'}, {'{HOURLY_SALARY}'}, {'{SALARY}'}, {'{GENDER}'}, {'{REQUIREMENTS}'}, {'{CONTACT}'}, {'{AGENCY_NAME}'}, {'{STATUS}'}.</p><Button type="submit" size="sm">Approve with this template</Button></form><form action={rejectBusinessSignup}><input type="hidden" name="orgId" value={b.id}/><Button type="submit" size="sm" variant="outline">Reject signup</Button></form></li>)}</ul> : <p className="text-sm text-muted-foreground">No pending business signups.</p>}
      </CardContent></Card>
      </>) : null}
      {tab === 'businesses' ? (<>
      <Card><CardContent className="space-y-4 p-6">
        <div><p className="font-semibold">Business leave requests</p><p className="text-sm text-muted-foreground">Approval requires explicit settlement confirmation and closes the business, removes its offers and public posts, and anonymizes retained history.</p></div>
        {leaveRequests.length ? <ul className="divide-y">{leaveRequests.map((r) => <li key={r.id} className="space-y-2 py-3"><div><p className="font-medium">{r.name} · @{r.telegramUsername}</p><p className="text-sm text-muted-foreground">{r.reasonCode.replaceAll('_',' ').toLowerCase()}{r.reasonText ? ' · ' + r.reasonText : ''}</p><p className="text-xs text-muted-foreground">Requested {new Date(r.requestedAt).toLocaleDateString('en-GB')}</p></div><form action={approveBusinessLeaveRequest} className="space-y-2 rounded-lg border p-3"><input type="hidden" name="requestId" value={r.id}/><label className="flex items-start gap-2 text-xs"><input type="checkbox" name="settledConfirmed" value="yes" required className="mt-0.5"/> I confirm all payments are received and the business account is settled.</label><Button type="submit" size="sm">Confirm settlement and approve closure</Button></form><form action={rejectBusinessLeaveRequest}><input type="hidden" name="requestId" value={r.id}/><Button type="submit" size="sm" variant="outline">Reject leave request</Button></form></li>)}</ul> : <p className="text-sm text-muted-foreground">No pending leave requests.</p>}
      </CardContent></Card>
      </>) : null}
      {tab === 'tutors' ? (<>
      <Card><CardContent className="space-y-4 p-6">
        <div><p className="font-semibold">Sefer proposals</p><p className="text-sm text-muted-foreground">Approve or reject new sefer suggestions.</p></div>
        {seferProposals.length ? <ul className="divide-y">{seferProposals.map((s) => <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-medium">{s.name}</p><p className="text-xs text-muted-foreground">{s.subCity}</p></div><div className="flex gap-2"><form action={setSeferStatus}><input type="hidden" name="id" value={s.id}/><input type="hidden" name="status" value="APPROVED"/><Button type="submit" size="sm">Approve</Button></form><form action={setSeferStatus}><input type="hidden" name="id" value={s.id}/><input type="hidden" name="status" value="REJECTED"/><Button type="submit" size="sm" variant="outline">Reject</Button></form></div></li>)}</ul> : <p className="text-sm text-muted-foreground">No pending sefer proposals.</p>}
      </CardContent></Card>
      </>) : null}
      {tab === 'feedback' ? (<>
      <Card><CardContent className="space-y-4 p-6">
        <div><p className="font-semibold">Parent feedback</p><p className="text-sm text-muted-foreground">Latest placement feedback submitted by parents.</p></div>
        {parentFeedback.length ? <ul className="divide-y">{parentFeedback.map((f) => <li key={f.id} className="space-y-1 py-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{f.agencyName} · {f.gradeLevel}, {f.subCity}</p><span className="text-sm font-semibold">{f.rating}/5</span></div><p className="text-xs text-muted-foreground">{f.category.toLowerCase().replaceAll('_',' ')} · {new Date(f.createdAt).toLocaleDateString('en-GB')}</p>{f.comment ? <p className="text-sm">{f.comment}</p> : null}</li>)}</ul> : <p className="text-sm text-muted-foreground">No parent feedback yet.</p>}
      </CardContent></Card>
      </>) : null}
      {tab === 'feedback' ? (<>
      <Card><CardContent className="space-y-4 p-6">
        <div><p className="font-semibold">Replacement requests</p><p className="text-sm text-muted-foreground">Requests linked to an earlier placed request.</p></div>
        {replacementRequests.length ? <ul className="divide-y">{replacementRequests.map((r) => <li key={r.id} className="flex items-center justify-between gap-3 py-2"><div><p className="font-medium">{r.gradeLevel} · {r.subCity}</p><p className="text-xs text-muted-foreground">Replacing {r.originalGrade} · {new Date(r.createdAt).toLocaleDateString('en-GB')}</p></div><span className="text-xs text-muted-foreground">{r.status.toLowerCase()}</span></li>)}</ul> : <p className="text-sm text-muted-foreground">No replacement requests yet.</p>}
      </CardContent></Card>
      </>) : null}
      {tab === 'operations' ? (<>
      <Card><CardContent className="space-y-4 p-6">
        <div><p className="font-semibold">Recent admin audit history</p><p className="text-sm text-muted-foreground">Latest recorded account and operational actions.</p></div>
        {auditEvents.length ? <ul className="divide-y">{auditEvents.map((e, i) => <li key={i} className="py-2"><p className="text-sm font-medium">{e.action.replaceAll('_',' ')}</p><p className="text-xs text-muted-foreground">{e.actorType} · {e.entityType ?? 'event'} · {new Date(e.createdAt).toLocaleString('en-GB')}</p></li>)}</ul> : <p className="text-sm text-muted-foreground">No audit events yet.</p>}
      </CardContent></Card>
      </>) : null}
      {tab === 'reports' ? (<>
      <Card><CardContent className="space-y-4 p-6">
        <div>
          <p className="font-semibold">Open reports</p>
          <p className="text-sm text-muted-foreground">Reported offers, newest first.</p>
        </div>
        <form id="bulk-report-form" action={bulkSetReportStatus} className="flex flex-wrap items-center gap-2 rounded-lg border p-3">
          <label htmlFor="bulk-report-status" className="text-sm">For selected reports:</label>
          <select id="bulk-report-status" name="status" defaultValue="REVIEWED" className="h-9 rounded-lg border bg-background px-2 text-sm">
            <option value="REVIEWED">Mark reviewed</option>
            <option value="DISMISSED">Dismiss</option>
          </select>
          <Button type="submit" size="sm">Apply to selected</Button>
          <span className="text-xs text-muted-foreground">Select up to 50 open reports.</span>
        </form>
        <ul className="divide-y">
          {reports.length === 0 ? <li className="py-3 text-sm text-muted-foreground">No open reports.</li> : null}
          {reports.map((r) => (
            <li key={r.id} className="space-y-2 py-3">
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" form="bulk-report-form" name="reportIds" value={r.id} className="mt-1"/><span><span className="font-medium">{r.offerTitle ?? 'Offer'}</span>{r.orgName ? <span className="text-muted-foreground"> · {r.orgName}</span> : null}</span></label>
              <p className="text-sm text-muted-foreground">{r.reason}</p>
              <div className="flex gap-2">
                <form action={setReportStatus}>
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="status" value="REVIEWED" />
                  <Button type="submit" size="sm">Mark reviewed</Button>
                </form>
                <form action={setReportStatus}>
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="status" value="DISMISSED" />
                  <Button type="submit" size="sm" variant="outline">Dismiss</Button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      </CardContent></Card>
      </>) : null}
    </main>
  );
}

export default function AdminPage({ searchParams }: { searchParams: Promise<{ q?: string; kind?: string; tab?: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <AdminContent searchParams={searchParams} />
    </Suspense>
  );
}
