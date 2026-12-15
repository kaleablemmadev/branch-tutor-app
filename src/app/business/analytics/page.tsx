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
      <section className="grid gap-3 sm:grid-cols-2">
        <Card><CardContent className="p-5"><p className="text-sm text-muted-foreground">Applicant acceptance rate</p><p className="mt-1 text-3xl font-semibold tabular-nums">{conversion}%</p><p className="mt-1 text-xs text-muted-foreground">{m.accepted} accepted out of {totalApplications} applications.</p></CardContent></Card>
        <Card><CardContent className="p-5"><p className="text-sm text-muted-foreground">Pipeline in progress</p><p className="mt-1 text-3xl font-semibold tabular-nums">{m.reviewing + m.shortlisted}</p><p className="mt-1 text-xs text-muted-foreground">{m.reviewing} reviewing · {m.shortlisted} shortlisted · {m.rejected} rejected.</p></CardContent></Card>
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
