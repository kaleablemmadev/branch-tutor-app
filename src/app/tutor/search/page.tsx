import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { getTutorProfile, searchOffers, type OpenOffer } from '@/lib/tutors';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import { AutoForm } from '@/components/auto-form';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Banknote, Calendar, UserRound, Building2, Users } from 'lucide-react';

type Params = { grades?: string | string[]; areas?: string | string[]; gender?: string };

function list(v: string | string[] | undefined): string[] {
  return v === undefined ? [] : Array.isArray(v) ? v : [v];
}

function pay(o: OpenOffer): string {
  return o.salaryUnit === 'HOUR' && o.salaryAmountEtb
    ? `${o.salaryAmountEtb.toLocaleString()} ETB / hour`
    : `${o.monthlySalaryEtb.toLocaleString()} ETB / month`;
}

function Offer({ o, i }: { o: OpenOffer; i: number }) {
  return (
    <li className="rise" style={{ animationDelay: `${Math.min(i, 8) * 60}ms` }}>
      <Card className="space-y-3 p-5 hover:-translate-y-0.5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-semibold leading-snug">{o.title}</h3>
          <Badge variant="success" className="shrink-0">{pay(o)}</Badge>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <Badge className="gap-1"><Users className="h-3 w-3" /> {o.gradeLevels.join(', ')}</Badge>
          <Badge className="gap-1"><Calendar className="h-3 w-3" /> {o.sessionsPerWeek}/week</Badge>
          <Badge className="gap-1"><UserRound className="h-3 w-3" /> {o.preferredTutorGender ?? 'Any'}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          {o.subCity}{o.locationDetail ? ` · ${o.locationDetail}` : ''} · {o.subjects.join(', ') || o.subject || 'Subject not specified'}
        </p>
        {o.requirements ? <p className="text-sm">{o.requirements}</p> : null}
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Building2 className="h-3 w-3" /> {o.agencyName}</p>
      </Card>
    </li>
  );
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

  const chip = 'cursor-pointer';

  return (
    <main className="space-y-6">
      <Link href="/tutor" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back
      </Link>
      <header className="rise space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Open offers</h1>
        <p className="text-muted-foreground">
          {offers.length === 0 ? 'Nothing matches these filters yet.' : `${offers.length} offer${offers.length === 1 ? '' : 's'}, newest first.`}
        </p>
      </header>

      <AutoForm method="get" className="rise space-y-5 rounded-2xl border border-border bg-card p-5 shadow-sm">
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-medium">Grades</legend>
          <div className="flex flex-wrap gap-2">
            {GRADES.map((g) => (
              <label key={g} className={chip}>
                <input type="checkbox" name="grades" value={g} defaultChecked={grades.includes(g)} className="peer sr-only" />
                <span className="inline-block rounded-full border border-border px-3 py-1 text-xs transition peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring">{g}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-medium">Sub-city</legend>
          <div className="flex flex-wrap gap-2">
            {SUB_CITIES.map((c) => (
              <label key={c} className={chip}>
                <input type="checkbox" name="areas" value={c} defaultChecked={areas.includes(c)} className="peer sr-only" />
                <span className="inline-block rounded-full border border-border px-3 py-1 text-xs transition peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring">{c}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium">Tutor gender</span>
          <select name="gender" defaultValue={gender ?? ''} className="h-9 rounded-lg border border-input bg-background px-3 text-sm">
            <option value="">Any</option>
            <option value="MALE">Male</option>
            <option value="FEMALE">Female</option>
          </select>
        </div>
        <noscript><Button type="submit" className="w-full">Show offers</Button></noscript>
      </AutoForm>

      <ul className="space-y-3">
        {offers.map((o, i) => <Offer key={o.id} o={o} i={i} />)}
      </ul>
    </main>
  );
}

export default function TutorSearch({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <SearchResults params={searchParams} />
    </Suspense>
  );
}
