import { connection } from 'next/server';
import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowUpRight, BriefcaseBusiness, CheckCircle2, Clock3, Plus, Sparkles, Users } from 'lucide-react';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { getAccount } from '@/lib/account';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import OffersList from './OffersList';
import { getStrings } from '@/lib/i18n';

type OfferRow = { id: string; title: string; status: string; subCity: string; postedAt: Date; applicants: number; monthlySalaryEtb: number; salaryUnit: string };
type Benchmark = { median: number | null; samples: number };

// Median monthly pay of recent open offers in the same sub-city. Needs at least 3 offers to be shown.
async function benchmarkFor(subCity: string): Promise<Benchmark> {
  const { rows } = await pool.query<{ median: number | null; samples: number }>(
    `SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY "monthlySalaryEtb")::float8 AS median, count(*)::int AS samples
     FROM "TutoringOffer"
     WHERE "subCity" = $1 AND "postedAt" > now() - interval '90 days'`,
    [subCity],
  );
  const r = rows[0];
  return r && r.samples >= 3 ? { median: r.median, samples: r.samples } : { median: null, samples: r?.samples ?? 0 };
}

async function BusinessHome({ searchParams }: { searchParams: Promise<{ created?: string; location?: string; error?: string }> }) {
  await connection();
  const { t } = await getStrings();
  const session = await getSession();
  if (!session) redirect('/signin?next=/business');
  const account = (await getAccount(session.telegramId)).business;
  if (!account) redirect('/register/business');

  const { created, location, error } = await searchParams;
  const organizationId = account.organizationId;
  const offers = organizationId
    ? (await pool.query<OfferRow>(
        `SELECT t.id, t.title, t.status, t."subCity", t."postedAt", t."monthlySalaryEtb", t."salaryUnit",
                ((SELECT count(*)::int FROM "OfferApplication" a WHERE a."offerId" = t.id) +
                 (SELECT count(*)::int FROM "ExternalTutorApplication" a WHERE a."offerId" = t.id)) AS applicants
         FROM "TutoringOffer" t
         WHERE t."organizationId" = $1 ORDER BY t."postedAt" DESC LIMIT 50`,
        [organizationId],
      )).rows
    : [];

  // Open offers older than 3 days with no applicants, with the typical pay in their sub-city for comparison.
  const threeDaysAgo = Date.now() - 3 * 24 * 60 * 60 * 1000;
  const slow = offers.filter((o) => o.status === 'OPEN' && o.applicants === 0 && new Date(o.postedAt).getTime() < threeDaysAgo);
  const slowWithBenchmark = await Promise.all(slow.map(async (o) => ({ offer: o, bench: await benchmarkFor(o.subCity) })));

  const approved = account.status === 'ACTIVE' || account.status === 'TRIAL';
  const openCount = offers.filter((offer) => offer.status === 'OPEN').length;
  const closedCount = offers.length - openCount;

  return (
    <main className="wide space-y-8">
      {slowWithBenchmark.length ? (
        <Card className="rise border-amber-200 bg-amber-50/60">
          <CardContent className="space-y-3 p-5">
            <p className="font-semibold text-amber-900">{slowWithBenchmark.length === 1 ? 'One offer' : `${slowWithBenchmark.length} offers`} with no applicants after 3 days</p>
            <ul className="space-y-2 text-sm">
              {slowWithBenchmark.map(({ offer, bench }) => (
                <li key={offer.id} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <Link href={`/business/offers/${offer.id}`} className="font-medium underline-offset-4 hover:underline">{offer.title}</Link>
                  <span className="text-amber-900/80">
                    {bench.median != null && offer.salaryUnit === 'MONTH'
                      ? `Typical pay in ${offer.subCity}: about ${Math.round(bench.median).toLocaleString()} ETB/month (${bench.samples} recent offers). Yours: ${Number(offer.monthlySalaryEtb).toLocaleString()} ETB.`
                      : 'Not enough recent offers in this area to compare pay yet.'}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
      <header className="rise flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-2 text-sm font-semibold text-primary"><BriefcaseBusiness className="h-4 w-4" /> Business workspace</p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{account.name}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={approved ? 'success' : 'warning'}>{approved ? (account.status === 'TRIAL' ? 'Trial account' : 'Approved business') : 'Waiting for approval'}</Badge>
            <span className="text-xs text-muted-foreground">{t.bizTagline}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline"><Link href="/business/analytics">Analytics</Link></Button>
          {account.permissions.includes('applicants:view') ? <Button asChild variant="outline"><Link href="/business/parent-requests">Parent requests</Link></Button> : null}
          {account.isOwner ? <Button asChild variant="outline"><Link href="/business/subscription">Subscription</Link></Button> : null}
          {account.isOwner ? <Button asChild variant="outline"><Link href="/business/leave">Leave request</Link></Button> : null}
          {account.isOwner ? <Button asChild variant="outline"><Link href="/business/team"><Users className="h-4 w-4" /> Team</Link></Button> : null}
          {approved && account.permissions.includes('offers:create') ? (
            <Button asChild size="lg"><Link href="/business/offers/new"><Plus className="h-4 w-4" /> Create offer</Link></Button>
          ) : null}
        </div>
      </header>

      {created === '1' ? (
        <div role="status" className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
          <div><p className="font-semibold">Your offer has been published.</p><p className="mt-0.5 opacity-80">{location === 'pending' ? 'The location was also sent for admin review. Your offer is saved and can be used while it is reviewed.' : 'It is now saved and available to the matching-tutor alert workflow.'}</p></div>
        </div>
      ) : null}
      {error === 'trial_limit' ? (
        <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">You have reached the five-offer trial limit. Register your business to continue posting.</div>
      ) : null}
      {error === 'not_approved' ? (
        <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">{t.bizNeedApproval}</div>
      ) : null}

      <section className="relative isolate overflow-hidden rounded-[2rem] bg-[#0b513b] px-6 py-7 text-white shadow-[0_18px_50px_-24px_rgba(6,78,59,0.65)] sm:px-9 sm:py-9">
        <div className="pointer-events-none absolute -right-12 -top-24 -z-10 h-72 w-72 rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -right-2 -top-14 -z-10 h-52 w-52 rounded-full border border-white/10" />
        <div className="grid gap-7 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-emerald-50"><Sparkles className="h-3.5 w-3.5" /> Build brighter learning journeys</span>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Find the right tutor for every opportunity.</h2>
            <p className="max-w-xl text-sm leading-6 text-emerald-50/80 sm:text-base">Create clear tutoring offers, reach tutors whose preferences match, and keep track of every opportunity from one calm workspace.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg" variant="outline" className="border-white/40 bg-transparent text-white hover:bg-white/10"><Link href="/business/template">Offer template</Link></Button>
            {approved && account.permissions.includes('offers:create') ? <Button asChild size="lg" className="bg-white text-emerald-950 hover:bg-emerald-50"><Link href="/business/offers/new">{t.bizCreateOffer} <ArrowUpRight className="h-4 w-4" /></Link></Button> : !approved ? <span className="rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-sm text-emerald-50">Offer publishing unlocks after approval</span> : null}
          </div>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-3">
        <Card><CardContent className="flex items-center justify-between p-5"><div><p className="text-sm text-muted-foreground">{t.bizTotalOffers}</p><p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{offers.length}</p></div><span className="grid h-11 w-11 place-items-center rounded-2xl bg-accent text-accent-foreground"><BriefcaseBusiness className="h-5 w-5" /></span></CardContent></Card>
        <Card><CardContent className="flex items-center justify-between p-5"><div><p className="text-sm text-muted-foreground">{t.bizOpenOffers}</p><p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{openCount}</p></div><span className="grid h-11 w-11 place-items-center rounded-2xl bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"><CheckCircle2 className="h-5 w-5" /></span></CardContent></Card>
        <Card><CardContent className="flex items-center justify-between p-5"><div><p className="text-sm text-muted-foreground">{t.bizClosedOffers}</p><p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{closedCount}</p></div><span className="grid h-11 w-11 place-items-center rounded-2xl bg-secondary text-secondary-foreground"><Clock3 className="h-5 w-5" /></span></CardContent></Card>
      </section>

      {!approved ? (
        <Card><CardContent className="flex items-start gap-3 p-5 text-sm text-muted-foreground"><Clock3 className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" /><p>You can explore your business workspace now. Offer publishing becomes available once an admin approves your business.</p></CardContent></Card>
      ) : null}

      <section className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 space-y-4">
          <div className="flex items-end justify-between gap-3">
            <div><h2 className="text-xl font-semibold tracking-tight">{t.bizYourOffers}</h2><p className="mt-1 text-sm text-muted-foreground">The latest opportunities posted by your business.</p></div>
            <span className="text-xs text-muted-foreground">{offers.length} shown</span>
          </div>
          <OffersList offers={offers.map((o) => ({ id: o.id, title: o.title, status: o.status, subCity: o.subCity, postedAt: new Date(o.postedAt).toISOString(), applicants: o.applicants, monthlySalaryEtb: Number(o.monthlySalaryEtb), salaryUnit: o.salaryUnit }))} />
        </div>
        <aside className="space-y-3">
          <Card><CardContent className="space-y-3 p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent text-accent-foreground"><Sparkles className="h-5 w-5" /></div>
            <h3 className="font-semibold">A stronger offer gets noticed</h3>
            <p className="text-sm leading-6 text-muted-foreground">Include the exact location, grades, subjects, weekly schedule and salary. Clear details help tutors decide if the opportunity fits.</p>
          </CardContent></Card>
          <Card><CardContent className="space-y-2 p-5">
            <p className="text-sm font-semibold">Need help?</p>
            <p className="text-sm leading-6 text-muted-foreground">Your Telegram bot remains connected to this workspace. Offers created here are stored in the same system.</p>
            <a href="https://t.me/NextTutorBot" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">Open Telegram bot <ArrowUpRight className="h-3.5 w-3.5" /></a>
          </CardContent></Card>
        </aside>
      </section>
    </main>
  );
}

export default function BusinessPage({ searchParams }: { searchParams: Promise<{ created?: string; location?: string; error?: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading your workspace…</p>}>
      <BusinessHome searchParams={searchParams} />
    </Suspense>
  );
}
