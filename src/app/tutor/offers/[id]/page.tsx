import { connection } from 'next/server';
import { Suspense } from 'react';
import Link from 'next/link';
import { redirect, notFound } from 'next/navigation';
import { ArrowLeft, MapPin, Wallet, Calendar, Building2, UserRound } from 'lucide-react';
import { pool } from '@/lib/db';
import { canSeeOfferSql } from '@/lib/early-access';
import { getSession } from '@/lib/session';
import { getTutorProfile } from '@/lib/tutors';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import OfferActions from './OfferActions';
import { getStrings } from '@/lib/i18n';
import { reportOffer } from '@/app/tutor/actions-features';
import { Button } from '@/components/ui/button';
import TranslateOffer from './TranslateOffer';

async function OfferDetail({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { t } = await getStrings();
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor');
  const profile = await getTutorProfile(Number(session.telegramId));
  if (!profile) redirect('/register/tutor');
  const { id } = await params;

  const { rows } = await pool.query<{
    id: string; title: string; subCity: string; locationDetail: string | null; gradeLevels: string[];
    subjects: string[]; sessionsPerWeek: number; sessionHours: number; salaryUnit: string;
    salaryAmountEtb: number; monthlySalaryEtb: number; preferredTutorGender: string | null;
    requirements: string | null; status: string; agencyName: string; seferName: string | null; postedAt: Date;
    applied: boolean; verified: boolean; saved: boolean;
  }>(
    `SELECT t.id, t.title, t."subCity", t."locationDetail", t."gradeLevels", t.subjects, t."sessionsPerWeek",
            t."sessionHours", t."salaryUnit", t."salaryAmountEtb", t."monthlySalaryEtb", t."preferredTutorGender",
            t.requirements, t.status, o.name AS "agencyName", sf.name AS "seferName", t."postedAt",
            (o."verifiedAt" IS NOT NULL) AS verified,
            EXISTS (SELECT 1 FROM "OfferApplication" a JOIN "TelegramSubscriber" s ON s.id = a."subscriberId"
                    WHERE a."offerId" = t.id AND s."telegramId" = $2) AS applied,
            EXISTS (SELECT 1 FROM "SavedOffer" f JOIN "TelegramSubscriber" s ON s.id = f."subscriberId"
                    WHERE f."offerId" = t.id AND s."telegramId" = $2) AS saved
     FROM "TutoringOffer" t
     JOIN "Organization" o ON o.id = t."organizationId"
     LEFT JOIN "Sefer" sf ON sf.id = t."seferId"
     WHERE t.id = $1 AND o.status IN ('ACTIVE', 'TRIAL')
       AND ${canSeeOfferSql('t', '$2::bigint')}`,
    [id, Number(session.telegramId)],
  );
  const o = rows[0];
  if (!o) notFound();

  await pool.query(
    `INSERT INTO "TutorRecentOfferView" ("subscriberId", "offerId", "viewedAt")
     SELECT id, $2, now() FROM "TelegramSubscriber" WHERE "telegramId" = $1
     ON CONFLICT ("subscriberId", "offerId") DO UPDATE SET "viewedAt" = EXCLUDED."viewedAt"`,
    [Number(session.telegramId), o.id],
  );

  const { rows: similarOffers } = await pool.query<{
    id: string; title: string; subCity: string; gradeLevels: string[];
    subjects: string[]; salaryUnit: string; salaryAmountEtb: number; monthlySalaryEtb: number;
  }>(
    `SELECT t.id, t.title, t."subCity", t."gradeLevels", t.subjects,
            t."salaryUnit", t."salaryAmountEtb", t."monthlySalaryEtb"
     FROM "TutoringOffer" t
     JOIN "Organization" org ON org.id = t."organizationId"
     WHERE t.id <> $1 AND t.status = 'OPEN' AND org.status IN ('ACTIVE', 'TRIAL')
       AND (t."preferredTutorGender" IS NULL OR ($6::text IS NOT NULL AND t."preferredTutorGender" = $6))
       AND (t."gradeLevels" && $2::text[] OR t.subjects && $3::text[] OR t."subCity" = $4)
       AND ${canSeeOfferSql('t', '$5::bigint')}
     ORDER BY
       (CASE WHEN t."subCity" = $4 THEN 4 ELSE 0 END +
        CASE WHEN t."gradeLevels" && $2::text[] THEN 3 ELSE 0 END +
        CASE WHEN cardinality($3::text[]) > 0 AND t.subjects && $3::text[] THEN 2 ELSE 0 END) DESC,
       t."postedAt" DESC
     LIMIT 4`,
    [id, o.gradeLevels, o.subjects, o.subCity, Number(session.telegramId), profile.gender],
  );

  const { rows: [salaryComparison] } = await pool.query<{
    sampleSize: number; medianEtb: number | null; lowerQuartileEtb: number | null; upperQuartileEtb: number | null;
  }>(
    `SELECT count(*)::int AS "sampleSize",
            percentile_cont(0.5) WITHIN GROUP (ORDER BY t."monthlySalaryEtb") AS "medianEtb",
            percentile_cont(0.25) WITHIN GROUP (ORDER BY t."monthlySalaryEtb") AS "lowerQuartileEtb",
            percentile_cont(0.75) WITHIN GROUP (ORDER BY t."monthlySalaryEtb") AS "upperQuartileEtb"
     FROM "TutoringOffer" t
     JOIN "Organization" org ON org.id = t."organizationId"
     WHERE t.id <> $1 AND t.status = 'OPEN' AND org.status IN ('ACTIVE', 'TRIAL')
       AND t."monthlySalaryEtb" > 0 AND t."subCity" = $4
       AND (t."gradeLevels" && $2::text[] OR t.subjects && $3::text[])
       AND (t."preferredTutorGender" IS NULL OR ($6::text IS NOT NULL AND t."preferredTutorGender" = $6))
       AND ${canSeeOfferSql('t', '$5::bigint')}`,
    [id, o.gradeLevels, o.subjects, o.subCity, Number(session.telegramId), profile.gender],
  );

  const pay = o.salaryUnit === 'HOUR'
    ? `${o.salaryAmountEtb.toLocaleString()} ETB / hour`
    : `${o.salaryAmountEtb.toLocaleString()} ETB / month`;
  const facts = [
    { icon: Calendar, label: 'Grades', value: o.gradeLevels.join(', ') },
    { icon: Calendar, label: 'Sessions', value: `${o.sessionsPerWeek} per week · ${o.sessionHours} h each` },
    { icon: UserRound, label: 'Tutor gender', value: o.preferredTutorGender ?? 'Any' },
    { icon: Building2, label: 'Agency', value: o.agencyName },
  ];

  return (
    <main className="space-y-6 pb-24">
      <Link href="/tutor" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to offers
      </Link>

      <div className="rise space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={o.status === 'OPEN' ? 'success' : 'secondary'}>{o.status.toLowerCase()}</Badge>
          {o.verified ? <Badge variant="success">Verified business</Badge> : null}
          {new Date(o.postedAt).getTime() + 6 * 3600 * 1000 > Date.now() ? <Badge variant="warning">Early access · referrers first</Badge> : null}
          {o.seferName ? <Badge variant="secondary">{o.seferName}</Badge> : null}
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">{o.title}</h1>
        <TranslateOffer text={[o.title, o.subCity, o.locationDetail].filter(Boolean).join(' · ')} />
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><MapPin className="h-4 w-4" /> {o.subCity}{o.locationDetail ? ` · ${o.locationDetail}` : ''}</p>
        <p className="flex items-center gap-2 text-lg font-semibold text-primary"><Wallet className="h-5 w-5" /> {pay}</p>
      </div>

      <Card className="rise">
        <CardContent className="grid gap-4 p-5 sm:grid-cols-2">
          {facts.map((f) => (
            <div key={f.label} className="flex items-start gap-3">
              <f.icon className="mt-0.5 h-4 w-4 text-primary" />
              <div>
                <p className="text-xs text-muted-foreground">{f.label}</p>
                <p className="text-sm font-medium">{f.value}</p>
              </div>
            </div>
          ))}
          {o.subjects.length ? (
            <div className="sm:col-span-2">
              <p className="text-xs text-muted-foreground">Subjects</p>
              <p className="text-sm font-medium">{o.subjects.join(', ')}</p>
            </div>
          ) : null}
          {o.requirements ? (
            <div className="sm:col-span-2">
              <p className="text-xs text-muted-foreground">Requirements</p>
              <p className="text-sm">{o.requirements}</p>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card className="rise">
        <CardContent className="space-y-3 p-5">
          <p className="text-sm font-medium">Report this offer</p>
          <form action={reportOffer} className="space-y-2">
            <input type="hidden" name="offerId" value={o.id} />
            <textarea name="reason" required minLength={5} maxLength={500} rows={2} placeholder="What is wrong with this offer?" className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/20" />
            <Button type="submit" variant="outline" size="sm">Send report</Button>
          </form>
        </CardContent>
      </Card>

      <OfferActions t={t} offerId={o.id} title={o.title} initiallyApplied={o.applied} initiallySaved={o.saved} isOpen={o.status === 'OPEN'} hasPhone={Boolean(profile.phoneNumber)} />

      {salaryComparison.sampleSize >= 3 && salaryComparison.medianEtb !== null ? (
        <Card>
          <CardContent className="space-y-2 p-5">
            <h2 className="font-semibold">Local pay comparison</h2>
            <p className="text-sm text-muted-foreground">
              Median monthly pay across {salaryComparison.sampleSize} other open offers in {o.subCity} with overlapping grades or subjects.
            </p>
            <p className="text-2xl font-semibold text-primary">{Math.round(Number(salaryComparison.medianEtb)).toLocaleString()} ETB / month</p>
            {salaryComparison.lowerQuartileEtb !== null && salaryComparison.upperQuartileEtb !== null ? (
              <p className="text-xs text-muted-foreground">
                Middle 50%: {Math.round(Number(salaryComparison.lowerQuartileEtb)).toLocaleString()}–{Math.round(Number(salaryComparison.upperQuartileEtb)).toLocaleString()} ETB / month.
              </p>
            ) : null}
            <p className="text-xs text-muted-foreground">This is a market reference, not a guaranteed salary or an evaluation of this offer.</p>
          </CardContent>
        </Card>
      ) : null}

      {similarOffers.length ? (
        <section className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold">Similar opportunities</h2>
            <p className="text-sm text-muted-foreground">Other open offers matching this offer&apos;s grades, subjects, or area.</p>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {similarOffers.map((offer) => (
              <li key={offer.id}>
                <Card className="h-full transition-colors hover:border-primary/50">
                  <CardContent className="space-y-2 p-4">
                    <Link href={`/tutor/offers/${offer.id}`} className="font-medium underline-offset-4 hover:underline">{offer.title}</Link>
                    <p className="text-xs text-muted-foreground">{offer.gradeLevels.join(', ')} · {offer.subCity}</p>
                    <p className="text-sm font-semibold text-primary">
                      {offer.salaryAmountEtb.toLocaleString()} ETB / {offer.salaryUnit === 'HOUR' ? 'hour' : 'month'}
                    </p>
                    {offer.subjects.length ? <p className="text-xs text-muted-foreground">{offer.subjects.join(', ')}</p> : null}
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}

export default function OfferPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <OfferDetail params={params} />
    </Suspense>
  );
}
