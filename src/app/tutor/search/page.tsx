import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getSession } from '@/lib/session';
import { getTutorProfile, searchOffers } from '@/lib/tutors';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import OfferSearch, { type OfferCard } from './OfferSearch';

function pay(salaryUnit: string, salaryAmountEtb: number | null, monthly: number): string {
  return salaryUnit === 'HOUR' && salaryAmountEtb
    ? `${salaryAmountEtb.toLocaleString()} ETB / hour`
    : `${monthly.toLocaleString()} ETB / month`;
}

async function SearchResults() {
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor/search');
  const profile = await getTutorProfile(Number(session.telegramId));
  if (!profile) redirect('/register/tutor');

  // Loads the newest open offers once; the filters then run on the device.
  const rows = await searchOffers({ grades: [], areas: [], gender: null }, 100);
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
    <main className="space-y-5">
      <Link href="/tutor" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back
      </Link>
      <header className="rise space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Open offers</h1>
      </header>
      <OfferSearch offers={offers} grades={GRADES} areas={SUB_CITIES} />
    </main>
  );
}

export default function TutorSearch() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <SearchResults />
    </Suspense>
  );
}
