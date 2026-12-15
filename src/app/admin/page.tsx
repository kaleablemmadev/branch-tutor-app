import { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { Card, CardContent } from '@/components/ui/card';

const ADMIN_ID = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);

async function AdminContent() {
  const session = await getSession();
  if (!session) redirect('/signin?next=/admin');
  // Only the admin account sees this page. Everyone else gets a plain 404.
  if (!ADMIN_ID || Number(session.telegramId) !== ADMIN_ID) notFound();

  const { rows: [m] } = await pool.query<Record<string, number>>(`
    SELECT
      (SELECT count(*)::int FROM "TelegramSubscriber") AS tutors,
      (SELECT count(*)::int FROM "TelegramSubscriber" WHERE status = 'ACTIVE') AS "tutorsActive",
      (SELECT count(*)::int FROM "TelegramSubscriber" WHERE "phoneNumber" IS NOT NULL) AS "tutorsWithPhone",
      (SELECT count(*)::int FROM "Organization" WHERE status = 'PENDING_APPROVAL') AS "businessesPending",
      (SELECT count(*)::int FROM "Organization" WHERE status = 'ACTIVE') AS "businessesActive",
      (SELECT count(*)::int FROM "Organization" WHERE status = 'TRIAL') AS "businessesTrial",
      (SELECT count(*)::int FROM "TutoringOffer" WHERE status = 'OPEN') AS "offersOpen",
      (SELECT count(*)::int FROM "TutoringOffer" WHERE "postedAt" > now() - interval '7 days') AS "offersThisWeek",
      (SELECT count(*)::int FROM "OfferApplication" WHERE "appliedAt" > now() - interval '7 days') AS "applicationsThisWeek",
      (SELECT count(*)::int FROM "OfferApplication" WHERE status = 'PENDING') AS "applicationsPending",
      (SELECT count(*)::int FROM "OfferApplication" WHERE status = 'ACCEPTED') AS "applicationsAccepted",
      (SELECT count(*)::int FROM "ParentRequest" WHERE "createdAt" > now() - interval '7 days') AS "requestsThisWeek"
  `);

  const { rows: daily } = await pool.query<{ day: string; applications: number }>(`
    SELECT to_char(d::date, 'DD Mon') AS day,
           (SELECT count(*)::int FROM "OfferApplication" a WHERE a."appliedAt"::date = d::date) AS applications
    FROM generate_series(current_date - 6, current_date, interval '1 day') AS d
    ORDER BY d
  `);
  const maxDaily = Math.max(1, ...daily.map((d) => d.applications));

  // Review lists only. Nothing is deleted or changed from here.
  const { rows: staleOffers } = await pool.query<{ title: string; subCity: string; postedAt: Date }>(
    `SELECT title, "subCity", "postedAt" FROM "TutoringOffer"
     WHERE status = 'OPEN' AND "postedAt" < now() - interval '30 days'
     ORDER BY "postedAt" ASC LIMIT 10`,
  );
  const { rows: [cleanup] } = await pool.query<{ staleOffers: number; quietTutors: number }>(`
    SELECT
      (SELECT count(*)::int FROM "TutoringOffer" WHERE status = 'OPEN' AND "postedAt" < now() - interval '30 days') AS "staleOffers",
      (SELECT count(*)::int FROM "TelegramSubscriber" s
         WHERE s."createdAt" < now() - interval '90 days'
           AND NOT EXISTS (SELECT 1 FROM "OfferApplication" a WHERE a."subscriberId" = s.id AND a."appliedAt" > now() - interval '90 days')) AS "quietTutors"
  `);

  const tiles: [string, number][] = [
    ['Tutors', m.tutors], ['Active tutors', m.tutorsActive], ['Tutors with phone', m.tutorsWithPhone],
    ['Businesses pending approval', m.businessesPending], ['Active businesses', m.businessesActive], ['Trial businesses', m.businessesTrial],
    ['Open offers', m.offersOpen], ['Offers this week', m.offersThisWeek], ['Applications this week', m.applicationsThisWeek],
    ['Applications awaiting owner', m.applicationsPending], ['Accepted applications', m.applicationsAccepted], ['Parent requests this week', m.requestsThisWeek],
  ];

  return (
    <main className="wide space-y-6">
      <div>
        <p className="text-sm font-medium text-primary">Admin</p>
        <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">Read-only. Approvals and decisions still happen in the bot.</p>
      </div>
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(([label, value]) => (
          <Card key={label} className="rise"><CardContent className="p-4">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{value.toLocaleString()}</p>
          </CardContent></Card>
        ))}
      </section>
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
    </main>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <AdminContent />
    </Suspense>
  );
}
