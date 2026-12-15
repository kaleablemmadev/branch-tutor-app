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
