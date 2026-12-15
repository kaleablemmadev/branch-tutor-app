import { connection } from 'next/server';
import { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, BriefcaseBusiness, CheckCircle2, Clock3, Users } from 'lucide-react';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { getBusinessAccess } from '@/lib/business-access';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

type Metrics = {
  offers: number; openOffers: number; applications: number; externalApplications: number;
  accepted: number; rejected: number; reviewing: number; shortlisted: number;
  applications30d: number; placed: number;
};

async function BusinessAnalyticsContent() {
  await connection();
  const session = await getSession();
  if (!session) redirect('/signin?next=/business/analytics');
  const access = await getBusinessAccess(session.telegramId);
  if (!access || !access.permissions.includes('offers:view')) notFound();

  const { rows: [m] } = await pool.query<Metrics>(
    `SELECT
       (SELECT count(*)::int FROM "TutoringOffer" WHERE "organizationId" = $1) AS offers,
       (SELECT count(*)::int FROM "TutoringOffer" WHERE "organizationId" = $1 AND status = 'OPEN') AS "openOffers",
       (SELECT count(*)::int FROM "OfferApplication" a JOIN "TutoringOffer" t ON t.id = a."offerId" WHERE t."organizationId" = $1) AS applications,
       (SELECT count(*)::int FROM "ExternalTutorApplication" a JOIN "TutoringOffer" t ON t.id = a."offerId" WHERE t."organizationId" = $1) AS "externalApplications",
       ((SELECT count(*)::int FROM "OfferApplication" a JOIN "TutoringOffer" t ON t.id = a."offerId" WHERE t."organizationId" = $1 AND a.status = 'ACCEPTED') +
        (SELECT count(*)::int FROM "ExternalTutorApplication" a JOIN "TutoringOffer" t ON t.id = a."offerId" WHERE t."organizationId" = $1 AND a."pipelineStage" = 'ACCEPTED')) AS accepted,
       ((SELECT count(*)::int FROM "OfferApplication" a JOIN "TutoringOffer" t ON t.id = a."offerId" WHERE t."organizationId" = $1 AND a.status = 'REJECTED') +
        (SELECT count(*)::int FROM "ExternalTutorApplication" a JOIN "TutoringOffer" t ON t.id = a."offerId" WHERE t."organizationId" = $1 AND a."pipelineStage" = 'REJECTED')) AS rejected,
       ((SELECT count(*)::int FROM "OfferApplication" a JOIN "TutoringOffer" t ON t.id = a."offerId" WHERE t."organizationId" = $1 AND a."pipelineStage" = 'REVIEWING') +
        (SELECT count(*)::int FROM "ExternalTutorApplication" a JOIN "TutoringOffer" t ON t.id = a."offerId" WHERE t."organizationId" = $1 AND a."pipelineStage" = 'REVIEWING')) AS reviewing,
       ((SELECT count(*)::int FROM "OfferApplication" a JOIN "TutoringOffer" t ON t.id = a."offerId" WHERE t."organizationId" = $1 AND a."pipelineStage" = 'SHORTLISTED') +
        (SELECT count(*)::int FROM "ExternalTutorApplication" a JOIN "TutoringOffer" t ON t.id = a."offerId" WHERE t."organizationId" = $1 AND a."pipelineStage" = 'SHORTLISTED')) AS shortlisted,
       ((SELECT count(*)::int FROM "OfferApplication" a JOIN "TutoringOffer" t ON t.id = a."offerId" WHERE t."organizationId" = $1 AND a."appliedAt" > now() - interval '30 days') +
        (SELECT count(*)::int FROM "ExternalTutorApplication" a JOIN "TutoringOffer" t ON t.id = a."offerId" WHERE t."organizationId" = $1 AND a."createdAt" > now() - interval '30 days')) AS "applications30d",
       (SELECT count(*)::int FROM "PlacementOutcome" p JOIN "TutoringOffer" t ON t.id = p."offerId" WHERE t."organizationId" = $1 AND p."ownerConfirmedAt" IS NOT NULL) AS placed`,
    [access.organizationId],
  );

  const { rows: byOffer } = await pool.query<{ id: string; title: string; status: string; applicants: number; accepted: number }>(
    `SELECT t.id, t.title, t.status,
       ((SELECT count(*)::int FROM "OfferApplication" a WHERE a."offerId" = t.id) +
        (SELECT count(*)::int FROM "ExternalTutorApplication" a WHERE a."offerId" = t.id)) AS applicants,
       ((SELECT count(*)::int FROM "OfferApplication" a WHERE a."offerId" = t.id AND a.status = 'ACCEPTED') +
        (SELECT count(*)::int FROM "ExternalTutorApplication" a WHERE a."offerId" = t.id AND a."pipelineStage" = 'ACCEPTED')) AS accepted
     FROM "TutoringOffer" t WHERE t."organizationId" = $1
     ORDER BY applicants DESC, t."postedAt" DESC LIMIT 10`,
    [access.organizationId],
  );

  const { rows: [operational] } = await pool.query<{
    mutualPlacements: number; waitingForTutor: number; waitingForBusiness: number;
    offersWithoutApplicants: number; staleApplications: number;
  }>(
    `SELECT
       (SELECT count(*)::int FROM "PlacementOutcome" p
        JOIN "TutoringOffer" t ON t.id = p."offerId"
        WHERE t."organizationId" = $1 AND p."ownerConfirmedAt" IS NOT NULL AND p."tutorConfirmedAt" IS NOT NULL) AS "mutualPlacements",
       (SELECT count(*)::int FROM "PlacementOutcome" p
        JOIN "TutoringOffer" t ON t.id = p."offerId"
        WHERE t."organizationId" = $1 AND p."ownerConfirmedAt" IS NOT NULL AND p."tutorConfirmedAt" IS NULL) AS "waitingForTutor",
       (SELECT count(*)::int FROM "PlacementOutcome" p
        JOIN "TutoringOffer" t ON t.id = p."offerId"
        WHERE t."organizationId" = $1 AND p."tutorConfirmedAt" IS NOT NULL AND p."ownerConfirmedAt" IS NULL) AS "waitingForBusiness",
       (SELECT count(*)::int FROM "TutoringOffer" t
        WHERE t."organizationId" = $1 AND t.status = 'OPEN'
          AND NOT EXISTS (SELECT 1 FROM "OfferApplication" a WHERE a."offerId" = t.id)
          AND NOT EXISTS (SELECT 1 FROM "ExternalTutorApplication" a WHERE a."offerId" = t.id)) AS "offersWithoutApplicants",
       ((SELECT count(*)::int FROM "OfferApplication" a
         JOIN "TutoringOffer" t ON t.id = a."offerId"
         WHERE t."organizationId" = $1 AND t.status = 'OPEN' AND a.status = 'PENDING' AND a."appliedAt" < now() - interval '3 days') +
        (SELECT count(*)::int FROM "ExternalTutorApplication" a
         JOIN "TutoringOffer" t ON t.id = a."offerId"
         WHERE t."organizationId" = $1 AND t.status = 'OPEN' AND a."pipelineStage" IN ('NEW','REVIEWING','SHORTLISTED')
           AND a."createdAt" < now() - interval '3 days')) AS "staleApplications"`,
    [access.organizationId],
  );

  const { rows: followUpOffers } = await pool.query<{ id: string; title: string; waiting: number; oldestWaitingAt: Date }>(
    `SELECT t.id, t.title, count(*)::int AS waiting, min(pending."createdAt") AS "oldestWaitingAt"
     FROM (
       SELECT a."offerId", a."appliedAt" AS "createdAt" FROM "OfferApplication" a
       WHERE a.status = 'PENDING' AND a."appliedAt" < now() - interval '3 days'
       UNION ALL
       SELECT a."offerId", a."createdAt" FROM "ExternalTutorApplication" a
       WHERE a."pipelineStage" IN ('NEW','REVIEWING','SHORTLISTED')
         AND a."createdAt" < now() - interval '3 days'
     ) pending
     JOIN "TutoringOffer" t ON t.id = pending."offerId"
     WHERE t."organizationId" = $1 AND t.status = 'OPEN'
     GROUP BY t.id, t.title
     ORDER BY "oldestWaitingAt" ASC, waiting DESC, t.title
     LIMIT 5`,
    [access.organizationId],
  );

  const { rows: noApplicantOffers } = await pool.query<{ id: string; title: string; postedAt: Date }>(
    `SELECT t.id, t.title, t."postedAt"
     FROM "TutoringOffer" t
     WHERE t."organizationId" = $1 AND t.status = 'OPEN'
       AND NOT EXISTS (SELECT 1 FROM "OfferApplication" a WHERE a."offerId" = t.id)
       AND NOT EXISTS (SELECT 1 FROM "ExternalTutorApplication" a WHERE a."offerId" = t.id)
     ORDER BY t."postedAt" ASC LIMIT 5`,
    [access.organizationId],
  );

  const { rows: weeklyApplications } = await pool.query<{ week: string; applications: number }>(
    `SELECT to_char(w.week_start, 'DD Mon') AS week,
       ((SELECT count(*)::int FROM "OfferApplication" a
         JOIN "TutoringOffer" t ON t.id = a."offerId"
         WHERE t."organizationId" = $1 AND a."appliedAt" >= w.week_start AND a."appliedAt" < w.week_start + interval '7 days') +
        (SELECT count(*)::int FROM "ExternalTutorApplication" a
         JOIN "TutoringOffer" t ON t.id = a."offerId"
         WHERE t."organizationId" = $1 AND a."createdAt" >= w.week_start AND a."createdAt" < w.week_start + interval '7 days')) AS applications
     FROM generate_series(date_trunc('week', now()) - interval '3 weeks',
                          date_trunc('week', now()), interval '1 week') AS w(week_start)
     ORDER BY w.week_start`,
    [access.organizationId],
  );

  const { rows: [introductionMetrics] } = await pool.query<{
    total: number; interested: number; moreInfo: number; declined: number; awaiting: number;
  }>(
    `SELECT count(*)::int AS total,
       count(*) FILTER (WHERE ps."responseStatus" = 'INTERESTED')::int AS interested,
       count(*) FILTER (WHERE ps."responseStatus" = 'MORE_INFO')::int AS "moreInfo",
       count(*) FILTER (WHERE ps."responseStatus" = 'NOT_INTERESTED')::int AS declined,
       count(*) FILTER (WHERE ps."responseStatus" = 'PENDING' AND ps."revokedAt" IS NULL AND ps."expiresAt" > now())::int AS awaiting
     FROM "ParentTutorShare" ps
     JOIN "Assignment" a ON a.id = ps."assignmentId"
     WHERE a."organizationId" = $1`,
    [access.organizationId],
  );

  const totalApplications = m.applications + m.externalApplications;
  const conversion = totalApplications ? Math.round((m.accepted / totalApplications) * 100) : 0;
  const tiles = [
    ['Total offers', m.offers, BriefcaseBusiness],
    ['Open offers', m.openOffers, CheckCircle2],
    ['All applicants', totalApplications, Users],
    ['Applications · last 30 days', m.applications30d, Clock3],
    ['Accepted', m.accepted, CheckCircle2],
    ['Confirmed placements', m.placed, Users],
  ] as const;

  return (
    <main className="wide space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div><p className="text-sm font-medium text-primary">Business workspace</p><h1 className="text-3xl font-semibold tracking-tight">Performance analytics</h1><p className="mt-1 text-sm text-muted-foreground">A snapshot of your offers and applicant pipeline.</p></div>
        <Button asChild variant="outline" size="sm"><Link href="/business"><ArrowLeft className="h-4 w-4" /> Workspace</Link></Button>
      </div>
      <section className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {tiles.map(([label, value, Icon]) => <Card key={label}><CardContent className="flex items-center justify-between gap-2 p-4"><div><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{Number(value).toLocaleString()}</p></div><Icon className="h-5 w-5 shrink-0 text-primary" /></CardContent></Card>)}
      </section>
      <Card><CardContent className="space-y-3 p-5">
        <div><h2 className="font-semibold">Parent tutor introductions</h2><p className="text-sm text-muted-foreground">How parents respond to tutor profiles your agency has shared.</p></div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {([
            ['Shared', introductionMetrics.total, 'ALL'],
            ['Interested', introductionMetrics.interested, 'INTERESTED'],
            ['More information', introductionMetrics.moreInfo, 'MORE_INFO'],
            ['Declined', introductionMetrics.declined, 'NOT_INTERESTED'],
            ['Awaiting response', introductionMetrics.awaiting, 'PENDING'],
          ] as const).map(([label, value, response]) => <Link key={label} href={`/business/parent-requests?response=${response}`} className="rounded-lg bg-muted/50 p-3 transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p></Link>)}
        </div>
        <p className="text-xs text-muted-foreground">Counts include all introductions for your agency, including expired or revoked links in the total shared figure.</p>
      </CardContent></Card>
      <section className="grid gap-3 sm:grid-cols-2">
        <Card><CardContent className="p-5"><p className="text-sm text-muted-foreground">Applicant acceptance rate</p><p className="mt-1 text-3xl font-semibold tabular-nums">{conversion}%</p><p className="mt-1 text-xs text-muted-foreground">{m.accepted} accepted out of {totalApplications} applications.</p></CardContent></Card>
        <Card><CardContent className="p-5"><p className="text-sm text-muted-foreground">Pipeline in progress</p><p className="mt-1 text-3xl font-semibold tabular-nums">{m.reviewing + m.shortlisted}</p><p className="mt-1 text-xs text-muted-foreground">{m.reviewing} reviewing · {m.shortlisted} shortlisted · {m.rejected} rejected.</p></CardContent></Card>
      </section>
      <section className="grid gap-3 sm:grid-cols-3">
        <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Mutually confirmed placements</p><p className="mt-1 text-3xl font-semibold tabular-nums">{operational.mutualPlacements}</p><p className="mt-1 text-xs text-muted-foreground">Both tutor and business confirmed.</p></CardContent></Card>
        <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Awaiting confirmation</p><p className="mt-1 text-3xl font-semibold tabular-nums">{operational.waitingForTutor + operational.waitingForBusiness}</p><p className="mt-1 text-xs text-muted-foreground">{operational.waitingForTutor} waiting for tutors · {operational.waitingForBusiness} waiting for businesses.</p></CardContent></Card>
        <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Applicants needing follow-up</p><p className="mt-1 text-3xl font-semibold tabular-nums">{operational.staleApplications}</p><p className="mt-1 text-xs text-muted-foreground">Pending for more than 3 days.</p></CardContent></Card>
      </section>
      <Card><CardContent className="space-y-4 p-5">
        <div><h2 className="font-semibold">Applicant activity · last 4 weeks</h2><p className="text-sm text-muted-foreground">Registered and external tutor applications combined.</p></div>
        <div className="grid grid-cols-4 items-end gap-3">
          {weeklyApplications.map((week) => {
            const max = Math.max(1, ...weeklyApplications.map((item) => item.applications));
            return <div key={week.week} className="flex min-w-0 flex-col items-center gap-2"><span className="text-xs font-medium tabular-nums">{week.applications}</span><div className="flex h-24 w-full items-end rounded-lg bg-muted/60"><div className="w-full rounded-lg bg-primary" style={{height:`${Math.max(4, week.applications / max * 100)}%`}}/></div><span className="text-[11px] text-muted-foreground">{week.week}</span></div>;
          })}
        </div>
      </CardContent></Card>
      <section className="grid gap-4 lg:grid-cols-2">
        <Card><CardContent className="space-y-3 p-5"><div><h2 className="font-semibold">Applications waiting for review</h2><p className="text-sm text-muted-foreground">Open offers with applicants waiting more than 3 days.</p></div>{followUpOffers.length ? <ul className="divide-y">{followUpOffers.map((offer) => <li key={offer.id} className="flex items-center justify-between gap-3 py-3"><Link href={`/business/offers/${offer.id}`} className="min-w-0 truncate text-sm font-medium hover:underline">{offer.title}</Link><span className="shrink-0 text-right"><span className="block text-xs font-semibold tabular-nums">{offer.waiting} waiting</span><span className="block text-[11px] text-muted-foreground">Oldest: {new Date(offer.oldestWaitingAt).toLocaleDateString('en-GB')}</span></span></li>)}</ul> : <p className="py-4 text-sm text-muted-foreground">No overdue applications. Great work.</p>}</CardContent></Card>
        <Card><CardContent className="space-y-3 p-5"><div><h2 className="font-semibold">Open offers without applicants</h2><p className="text-sm text-muted-foreground">{operational.offersWithoutApplicants} open offers have not received an application yet.</p></div>{noApplicantOffers.length ? <ul className="divide-y">{noApplicantOffers.map((offer) => <li key={offer.id} className="flex items-center justify-between gap-3 py-3"><Link href={`/business/offers/${offer.id}`} className="min-w-0 truncate text-sm font-medium hover:underline">{offer.title}</Link><span className="shrink-0 text-xs text-muted-foreground">{new Date(offer.postedAt).toLocaleDateString('en-GB')}</span></li>)}</ul> : <p className="py-4 text-sm text-muted-foreground">Every open offer has received at least one application.</p>}</CardContent></Card>
      </section>
      <Card><CardContent className="space-y-4 p-5">
        <div><h2 className="font-semibold">Offer performance</h2><p className="text-sm text-muted-foreground">Top 10 offers by applicant count. Includes in-app and external applications.</p></div>
        {byOffer.length ? <ul className="divide-y">{byOffer.map((offer) => <li key={offer.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><Link className="truncate font-medium hover:underline" href={`/business/offers/${offer.id}`}>{offer.title}</Link><p className="text-xs text-muted-foreground">{offer.status.toLowerCase()}</p></div><div className="shrink-0 text-right"><p className="font-semibold tabular-nums">{offer.applicants} applicants</p><p className="text-xs text-muted-foreground">{offer.accepted} accepted</p></div></li>)}</ul> : <p className="py-6 text-center text-sm text-muted-foreground">Publish an offer to start seeing performance data.</p>}
      </CardContent></Card>
    </main>
  );
}

export default function BusinessAnalyticsPage() {
  return <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}><BusinessAnalyticsContent /></Suspense>;
}
