import { Suspense } from 'react';
import Link from 'next/link';
import { Bell, ClipboardList, Bookmark, CheckCircle2, Circle, CalendarClock, Clock3 } from 'lucide-react';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { getTutorProfile, searchOffers } from '@/lib/tutors';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import OfferSearch, { type OfferCard } from './search/OfferSearch';
import DetailsCard from './DetailsCard';
import NotificationBar from '@/components/NotificationBar';
import PushOptIn from '@/components/PushOptIn';
import InstallAppButton from '@/components/InstallAppButton';
import TutorWelcomeTour from './TutorWelcomeTour';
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

  // Fetch the dashboard counters in one database round trip instead of three.
  const { rows: statsRows } = await pool.query<{
    appliedIds: string[];
    availableDays: number;
    savedIds: string[];
  }>(
    `WITH tutor AS MATERIALIZED (
       SELECT id FROM "TelegramSubscriber" WHERE "telegramId" = $1 LIMIT 1
     )
     SELECT
       COALESCE((
         SELECT array_agg(a."offerId")
         FROM "OfferApplication" a
         JOIN tutor t ON t.id = a."subscriberId"
       ), ARRAY[]::text[]) AS "appliedIds",
       COALESCE((
         SELECT count(*)::int
         FROM "TutorAvailability" av
         JOIN tutor t ON t.id = av."subscriberId"
       ), 0) AS "availableDays",
       COALESCE((
         SELECT array_agg(f."offerId")
         FROM "SavedOffer" f
         JOIN tutor t ON t.id = f."subscriberId"
       ), ARRAY[]::text[]) AS "savedIds"`,
    [Number(session.telegramId)],
  );
  const { appliedIds, availableDays, savedIds } = statsRows[0];

  // Newest open offers first. Search and filters run on the device.
  const rows = await searchOffers({ grades: [], areas: [], gender: null, tutorGender: profile.gender, tutorTelegramId: Number(session.telegramId), tutorSeferId: profile.seferId }, 100);
  const score = (o: (typeof rows)[number]) =>
    (profile.seferId && o.seferId === profile.seferId ? 4 : 0) +
    (o.subCity === profile.subCity ? 2 : 0) +
    (profile.minSalaryEtb == null || o.monthlySalaryEtb >= profile.minSalaryEtb ? 1 : 0);
  rows.sort((a, b) => score(b) - score(a) || new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime());

  const offers: OfferCard[] = rows.map((o) => ({
    id: o.id,
    seferId: o.seferId,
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

  const profileChecklist = [
    { label: 'Name', complete: Boolean(profile.firstName?.trim()) },
    { label: 'Phone number', complete: Boolean(profile.phoneNumber) },
    { label: 'Sub-city', complete: Boolean(profile.subCity) },
    { label: 'Grades', complete: profile.grades.length > 0 },
    { label: 'Subjects', complete: profile.subjects.length > 0 },
    { label: 'Gender', complete: Boolean(profile.gender) },
    { label: 'Weekly availability', complete: availableDays > 0 },
  ];
  const completedProfileItems = profileChecklist.filter((item) => item.complete).length;
  const profilePercent = Math.round((completedProfileItems / profileChecklist.length) * 100);

  return (
    <main className="wide space-y-6">
      <header className="rise space-y-1">
        <p className="text-sm font-medium text-primary">Branch Tutor</p>
        <div className="flex items-start justify-between gap-3"><h1 className="text-3xl font-semibold tracking-tight">{t.openOffers}</h1><LanguageToggle label={t.language} next={lang === 'am' ? 'en' : 'am'} /></div>
        <div className="flex flex-wrap gap-2 pt-2">
          <Link href="/tutor/notifications" className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition hover:bg-muted"><Bell className="h-4 w-4" /> Notification centre</Link>
          <Link href="/tutor/applications" className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition hover:bg-muted"><ClipboardList className="h-4 w-4" /> My applications</Link>
          <Link href="/tutor/saved" className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition hover:bg-muted"><Bookmark className="h-4 w-4" /> Saved offers</Link>
          <Link href="/tutor/availability" className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition hover:bg-muted"><CalendarClock className="h-4 w-4" /> Availability</Link>
          <Link href="/tutor/recent" className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition hover:bg-muted"><Clock3 className="h-4 w-4" /> Recently viewed</Link>
          <TutorWelcomeTour />
          <InstallAppButton />
        </div>
        <PushOptIn />
        <NotificationBar t={t} />
      </header>

      <Card className="rise">
        <CardContent className="grid grid-cols-3 divide-x p-4">
          <div className="px-2"><p className="text-xs text-muted-foreground">Applications</p><p className="mt-1 text-2xl font-semibold tabular-nums">{appliedIds.length}</p></div>
          <div className="px-2"><p className="text-xs text-muted-foreground">Saved offers</p><p className="mt-1 text-2xl font-semibold tabular-nums">{savedIds.length}</p></div>
          <div className="px-2"><p className="text-xs text-muted-foreground">Available days</p><p className="mt-1 text-2xl font-semibold tabular-nums">{availableDays}/7</p></div>
        </CardContent>
      </Card>

      {profilePercent < 100 ? (
        <Card className="rise">
          <CardContent className="space-y-3 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">Complete your tutor profile</p>
                <p className="text-xs text-muted-foreground">{completedProfileItems} of {profileChecklist.length} details added · {profilePercent}%</p>
              </div>
              <span className="text-lg font-semibold tabular-nums text-primary">{profilePercent}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${profilePercent}%` }} /></div>
            <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
              {profileChecklist.map((item) => (
                <span key={item.label} className="inline-flex items-center gap-1.5">
                  {item.complete ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <Circle className="h-3.5 w-3.5" />}
                  {item.label}
                </span>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">A complete profile helps businesses assess your applications.</p>
            <Link href="/register/tutor" className="inline-block text-sm font-medium text-primary underline-offset-4 hover:underline">Complete missing details</Link>
          </CardContent>
        </Card>
      ) : null}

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
