import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { getTutorProfile, searchOffers, type OpenOffer } from '@/lib/tutors';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';

type Params = { grades?: string | string[]; areas?: string | string[]; gender?: string };

function list(v: string | string[] | undefined): string[] {
  return v === undefined ? [] : Array.isArray(v) ? v : [v];
}

function offerLines(o: OpenOffer): string[] {
  const salary =
    o.salaryUnit === 'HOUR' && o.salaryAmountEtb
      ? `${o.salaryAmountEtb.toLocaleString()} ETB per hour`
      : `${o.monthlySalaryEtb.toLocaleString()} ETB per month`;
  return [
    `Grades: ${o.gradeLevels.join(', ')}`,
    `Area: ${o.subCity}${o.locationDetail ? ` (${o.locationDetail})` : ''}`,
    `Subjects: ${o.subjects.join(', ') || o.subject || 'Not specified'}`,
    `Sessions: ${o.sessionsPerWeek} per week`,
    `Pay: ${salary}`,
    `Tutor gender: ${o.preferredTutorGender ?? 'Any'}`,
    `Agency: ${o.agencyName}`,
  ];
}

async function SearchResults({ params }: { params: Promise<Params> }) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor/search');
  const profile = await getTutorProfile(Number(session.telegramId));
  if (!profile) redirect('/register/tutor');

  const p = await params;
  const grades = list(p.grades);
  const areas = list(p.areas);
  const gender = p.gender === 'MALE' || p.gender === 'FEMALE' ? p.gender : null;
  const offers = await searchOffers({ grades, areas, gender });

  return (
    <main className="mx-auto max-w-md space-y-6 p-6">
      <Link href="/tutor" className="text-sm text-gray-600">← Back</Link>
      <h1 className="text-xl font-semibold">Open offers</h1>

      <form className="space-y-4 rounded-lg border p-4 text-sm" method="get">
        <fieldset className="space-y-1">
          <legend className="font-medium">Grades</legend>
          <div className="grid grid-cols-3 gap-1">
            {GRADES.map((g) => (
              <label key={g} className="flex items-center gap-1">
                <input type="checkbox" name="grades" value={g} defaultChecked={grades.includes(g)} /> {g}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="space-y-1">
          <legend className="font-medium">Areas</legend>
          <div className="grid grid-cols-2 gap-1">
            {SUB_CITIES.map((c) => (
              <label key={c} className="flex items-center gap-1">
                <input type="checkbox" name="areas" value={c} defaultChecked={areas.includes(c)} /> {c}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex items-center gap-2">
          Gender:
          <select name="gender" defaultValue={gender ?? ''} className="rounded border px-2 py-1">
            <option value="">Any</option>
            <option value="MALE">Male</option>
            <option value="FEMALE">Female</option>
          </select>
        </label>
        <button type="submit" className="w-full rounded-lg bg-black px-4 py-2 text-white">Show offers</button>
      </form>

      <p className="text-sm text-gray-600">
        {offers.length === 0 ? 'No open offers match these filters.' : `${offers.length} offer(s), newest first.`}
      </p>

      <ul className="space-y-3">
        {offers.map((o) => (
          <li key={o.id} className="space-y-1 rounded-lg border p-4 text-sm">
            <p className="font-medium">{o.title}</p>
            {offerLines(o).map((line) => <p key={line}>{line}</p>)}
            {o.requirements ? <p className="text-gray-600">{o.requirements}</p> : null}
          </li>
        ))}
      </ul>
    </main>
  );
}

export default function TutorSearch({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm">Loading…</p>}>
      <SearchResults params={searchParams} />
    </Suspense>
  );
}
