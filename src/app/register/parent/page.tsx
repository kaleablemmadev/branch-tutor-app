import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import { SESSION_OPTIONS, BUDGET_MIN, BUDGET_MAX } from '@/lib/parent-rules';
import { saveParentRequest } from './actions';
import ParentDescriptionAssistant from './ParentDescriptionAssistant';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Phone, Users, MapPin, BookOpen, CalendarDays, Wallet, UserRound, StickyNote, Baby } from 'lucide-react';

const ERRORS: Record<string, string> = {
  contact: 'Please enter a phone number or Telegram @username.',
  grades: 'Please choose at least one grade.',
  area: 'Please choose a sub-city.',
  sessions: 'Please choose how many sessions per week.',
  budget: `Please enter a monthly budget between ${BUDGET_MIN} and ${BUDGET_MAX} ETB.`,
};

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="rise space-y-3">
      <div className="flex items-center gap-3">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{n}</span>
        <h2 className="font-medium">{title}</h2>
      </div>
      {children}
    </section>
  );
}

const chip = 'block rounded-xl border border-border bg-card px-3 py-2.5 text-center text-sm transition-all group-hover:border-primary/50 peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring';

async function ParentForm({ error }: { error?: string }) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/register/parent');
  const { rows: parents } = await pool.query<{ id: string }>(
    `SELECT id FROM "Parent" WHERE "telegramId" = $1`, [Number(session.telegramId)],
  );
  const { rows: children } = parents[0]
    ? await pool.query<{ id: string; name: string }>(
        `SELECT id, name FROM "ParentChild" WHERE "parentId" = $1 ORDER BY "createdAt" ASC`, [parents[0].id],
      )
    : { rows: [] as { id: string; name: string }[] };

  return (
    <main className="space-y-8">
      <header className="rise space-y-2">
        <p className="text-sm font-medium text-primary">Parent</p>
        <h1 className="text-3xl font-semibold tracking-tight">Request a tutor</h1>
        <p className="text-muted-foreground">Agencies see your request and contact you. Only you choose who to work with.</p>
        {error && ERRORS[error] ? <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{ERRORS[error]}</p> : null}
      </header>

      <form action={saveParentRequest} data-parent-request-form className="space-y-8">
        <ParentDescriptionAssistant grades={GRADES} subCities={SUB_CITIES} />
        <Step n={1} title="How can agencies reach you?">
          <div className="flex items-center gap-2">
            <Phone className="h-4 w-4 shrink-0 text-muted-foreground" />
            <Input name="contact" required minLength={3} maxLength={100} placeholder="09… or @username" />
          </div>
        </Step>

        <Step n={2} title="Which child is this request for?">
          {children.length ? <div className="space-y-2"><Label htmlFor="childId">Existing child profile</Label><select id="childId" name="childId" defaultValue="" className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm"><option value="">Create a new child profile</option>{children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}</select></div> : null}
          <div className="flex items-center gap-2"><Baby className="h-4 w-4 shrink-0 text-muted-foreground"/><Input name="childName" maxLength={60} placeholder="New child's name or nickname"/></div>
          <p className="text-xs text-muted-foreground">Choose an existing child, or enter a name to create a profile. This is private to your parent account.</p>
        </Step>

        <Step n={3} title="Child's grade (one request per grade)">
          <div className="grid grid-cols-3 gap-2">
            {GRADES.map((g) => (
              <label key={g} className="group cursor-pointer">
                <input type="checkbox" name="grades" value={g} className="peer sr-only" />
                <span className={chip}>{g}</span>
              </label>
            ))}
          </div>
        </Step>

        <Step n={4} title="Sub-city">
          <div className="grid grid-cols-2 gap-2">
            {SUB_CITIES.map((city) => (
              <label key={city} className="group cursor-pointer">
                <input type="radio" name="subCity" value={city} required className="peer sr-only" />
                <span className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2.5 text-sm transition-all group-hover:border-primary/50 peer-checked:border-primary peer-checked:bg-accent peer-checked:text-accent-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
                  <MapPin className="h-4 w-4 shrink-0 opacity-60" /> {city}
                </span>
              </label>
            ))}
          </div>
          <Input name="locationDetail" maxLength={200} placeholder="Nearby landmark (optional)" />
        </Step>

        <Step n={5} title="Sessions and budget">
          <Card>
            <CardContent className="space-y-5 p-4">
              <div className="space-y-2">
                <Label className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-primary" /> Sessions per week</Label>
                <div className="grid grid-cols-4 gap-2">
                  {SESSION_OPTIONS.map((n) => (
                    <label key={n} className="group cursor-pointer">
                      <input type="radio" name="sessionsPerWeek" value={n} required className="peer sr-only" />
                      <span className={chip}>{n}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="budgetEtb" className="flex items-center gap-2"><Wallet className="h-4 w-4 text-primary" /> Monthly budget (ETB)</Label>
                <Input id="budgetEtb" name="budgetEtb" required inputMode="numeric" placeholder={`${BUDGET_MIN}–${BUDGET_MAX}, e.g. 2500`} />
              </div>
            </CardContent>
          </Card>
        </Step>

        <Step n={6} title="Tutor gender">
          <div className="grid grid-cols-3 gap-2">
            {[{ v: 'ANY', l: 'Any' }, { v: 'MALE', l: 'Male' }, { v: 'FEMALE', l: 'Female' }].map((g) => (
              <label key={g.v} className="group cursor-pointer">
                <input type="radio" name="preferredTutorGender" value={g.v} defaultChecked={g.v === 'ANY'} className="peer sr-only" />
                <span className={`${chip} flex items-center justify-center gap-1.5`}><UserRound className="h-4 w-4 opacity-70" /> {g.l}</span>
              </label>
            ))}
          </div>
        </Step>

        <Step n={7} title="Details (optional)">
          <Card>
            <CardContent className="space-y-4 p-4">
              <div className="flex items-center gap-2"><BookOpen className="h-4 w-4 shrink-0 text-muted-foreground" /><Input name="weakSubjects" maxLength={300} placeholder="Subjects, e.g. Mathematics, English" /></div>
              <div className="flex items-center gap-2"><StickyNote className="h-4 w-4 shrink-0 text-muted-foreground" /><Input name="notes" maxLength={500} placeholder="Anything else the agency should know" /></div>
            </CardContent>
          </Card>
        </Step>

        <Button type="submit" size="lg" className="w-full"><Users className="h-4 w-4" /> Send request</Button>
      </form>
    </main>
  );
}

export default function ParentRegistration({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <ParentWithParams searchParams={searchParams} />
    </Suspense>
  );
}

async function ParentWithParams({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <ParentForm error={error} />;
}
