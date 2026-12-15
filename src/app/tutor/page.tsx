import { Suspense } from 'react';
import Link from 'next/link';
import { Bell, ClipboardList, Bookmark } from 'lucide-react';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { getTutorProfile, searchOffers } from '@/lib/tutors';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import OfferSearch, { type OfferCard } from './search/OfferSearch';
import DetailsCard from './DetailsCard';
import NotificationBar from '@/components/NotificationBar';
import PushOptIn from '@/components/PushOptIn';
import LanguageToggle from '@/components/LanguageToggle';
import { getStrings } from '@/lib/i18n';
import { Card, CardContent } from '@/components/ui/card';
import { pool } from '@/lib/db';

function pay(salaryUnit: string, salaryAmountEtb: number | null, monthly: number): string {
  return salaryUnit === 'HOUR' && salaryAmountEtb
    ? `${salaryAmountEtb.toLocaleString()} ETB / hour`
    : `${monthly.toLocaleString()} ETB / month`;
}

async function TutorHome() {
  const { lang, t } = await getStrings();
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor');
  const profile = await getTutorProfile(Number(session.telegramId));
  if (!profile) redirect('/register/tutor');

  const { rows: appliedRows } = await pool.query<{ offerId: string }>(
    `SELECT a."offerId" FROM "OfferApplication" a JOIN "TelegramSubscriber" s ON s.id = a."subscriberId"
     WHERE s."telegramId" = $1`,
    [Number(session.telegramId)],
  );
  const appliedIds = appliedRows.map((r) => r.offerId);
  const { rows: savedRows } = await pool.query<{ offerId: string }>(
    `SELECT f."offerId" FROM "SavedOffer" f
     JOIN "TelegramSubscriber" s ON s.id = f."subscriberId"
     WHERE s."telegramId" = $1`,
    [Number(session.telegramId)],
  );
  const savedIds = savedRows.map((r) => r.offerId);

  // Newest open offers first. Search and filters run on the device.
  const rows = await searchOffers({ grades: [], areas: [], gender: null, tutorGender: profile.gender, tutorTelegramId: Number(session.telegramId) }, 100);
  const score = (o: (typeof rows)[number]) =>
    (profile.seferId && o.seferId === profile.seferId ? 4 : 0) +
    (o.subCity === profile.subCity ? 2 : 0) +
    (profile.minSalaryEtb == null || o.monthlySalaryEtb >= profile.minSalaryEtb ? 1 : 0);
  rows.sort((a, b) => score(b) - score(a) || new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime());

  const offers: OfferCard[] = rows.map((o) => ({
    id: o.id,
    title: o.title,
    gradeLevels: o.gradeLevels,
    subCity: o.subCity,
    locationDetail: o.locationDetail,
    subjects: o.subjects,
    subject: o.subject,
    sessionsPerWeek: o.sessionsPerWeek,
    payLabel: pay(o.salaryUnit, o.salaryAmountEtb, o.monthlySalaryEtb),
    preferredTutorGender: o.preferredTutorGender,
    requirements: o.requirements,
    agencyName: o.agencyName,
    postedAt: new Date(o.postedAt).toISOString(),
  }));

  return (
    <main className="wide space-y-6">
      <header className="rise space-y-1">
        <p className="text-sm font-medium text-primary">Branch Tutor</p>
        <div className="flex items-start justify-between gap-3"><h1 className="text-3xl font-semibold tracking-tight">{t.openOffers}</h1><LanguageToggle label={t.language} next={lang === 'am' ? 'en' : 'am'} /></div>
        <div className="flex flex-wrap gap-2 pt-2">
          <Link href="/tutor/notifications" className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition hover:bg-muted"><Bell className="h-4 w-4" /> Notification centre</Link>
          <Link href="/tutor/applications" className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition hover:bg-muted"><ClipboardList className="h-4 w-4" /> My applications</Link>
          <Link href="/tutor/saved" className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition hover:bg-muted"><Bookmark className="h-4 w-4" /> Saved offers</Link>
        </div>
        <PushOptIn />
        <NotificationBar t={t} />
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px] lg:items-start">
        <div className="min-w-0">
          <OfferSearch t={t} offers={offers} grades={GRADES} areas={SUB_CITIES} appliedIds={appliedIds} savedIds={savedIds} hasPhone={Boolean(profile.phoneNumber)} />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6">
          <div className="lg:hidden">
            <details className="group rounded-2xl border border-border bg-card p-4">
              <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium">
                My details <span className="text-xs text-muted-foreground transition-transform group-open:rotate-180">▾</span>
              </summary>
              <div className="mt-3"><DetailsCard profile={profile} /></div>
            </details>
          </div>
          <div className="hidden lg:block">
            <DetailsCard profile={profile} />
          </div>
        </aside>
      </div>
    </main>
  );
}

export default function TutorPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <TutorHome />
    </Suspense>
  );
}
