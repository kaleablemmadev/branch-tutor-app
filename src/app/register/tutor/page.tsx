import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import { saveTutor } from './actions';
import { getAccount } from '@/lib/account';
import { getApprovedSefers } from '@/lib/sefers';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { MapPin, Sparkles, Clock } from 'lucide-react';

const ERRORS: Record<string, string> = {
  area: 'Please choose your sub-city.',
  grades: 'Please choose at least one grade.',
  sefer_name: 'A proposed sefer needs at least 2 characters.',
  sefer_exists: 'A sefer with that name already exists. Choose it from the list above.',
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

async function TutorForm({ error }: { error?: string }) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/register/tutor');
  const current = (await getAccount(session.telegramId)).tutor;
  const sefers = await getApprovedSefers();

  return (
    <main className="space-y-8">
      <header className="rise space-y-2">
        <p className="text-sm font-medium text-primary">Tutor</p>
        <h1 className="text-3xl font-semibold tracking-tight">{current ? 'Your tutor details' : 'Register as a tutor'}</h1>
        <p className="text-muted-foreground">
          {current ? 'Change anything below and save.' : 'Two quick choices. You can change them any time.'}
        </p>
        {error && ERRORS[error] ? <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{ERRORS[error]}</p> : null}
      </header>

      <form action={saveTutor} className="space-y-8">
        <Step n={1} title="Which sub-city do you teach in?">
          <div className="grid grid-cols-2 gap-2">
            {SUB_CITIES.map((city) => (
              <label key={city} className="group cursor-pointer">
                <input type="radio" name="subCity" value={city} required defaultChecked={current?.subCity === city} className="peer sr-only" />
                <span className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-3 text-sm transition-all group-hover:border-primary/50 peer-checked:border-primary peer-checked:bg-accent peer-checked:text-accent-foreground peer-checked:shadow-sm peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
                  <MapPin className="h-4 w-4 shrink-0 opacity-60" /> {city}
                </span>
              </label>
            ))}
          </div>
        </Step>

        <Step n={2} title="Which grades do you teach?">
          <div className="grid grid-cols-3 gap-2">
            {GRADES.map((grade) => (
              <label key={grade} className="group cursor-pointer">
                <input type="checkbox" name="grades" value={grade} defaultChecked={current?.grades.includes(grade)} className="peer sr-only" />
                <span className="block rounded-xl border border-border bg-card px-2 py-2.5 text-center text-sm transition-all group-hover:border-primary/50 peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
                  {grade}
                </span>
              </label>
            ))}
          </div>
        </Step>

        <Step n={3} title="Your sefer (optional)">
          <Card>
            <CardContent className="space-y-4 p-4">
              <p className="text-sm text-muted-foreground">Used to order offers near you. It never limits which offers you see.</p>
              <select
                name="seferId"
                defaultValue={current?.seferId ?? ''}
                className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                <option value="">No sefer</option>
                {[...new Set(sefers.map((s) => s.subCity))].map((city) => (
                  <optgroup key={city} label={city}>
                    {sefers.filter((s) => s.subCity === city).map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
              {current?.pendingSefer ? (
                <Badge variant="warning" className="gap-1"><Clock className="h-3 w-3" /> Waiting for approval: {current.pendingSefer}</Badge>
              ) : null}
              <div className="space-y-2 pt-2">
                <Label htmlFor="proposedSefer" className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-primary" /> Sefer not listed?</Label>
                <Input id="proposedSefer" name="proposedSefer" maxLength={40} placeholder="Type its name" />
                <p className="text-xs text-muted-foreground">An admin approves it first. Choose your sub-city above.</p>
              </div>
            </CardContent>
          </Card>
        </Step>

        <Button type="submit" size="lg" className="w-full">
          {current ? 'Save changes' : 'Finish registration'}
        </Button>
      </form>
    </main>
  );
}

export default function TutorRegistration({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <TutorFormWithParams searchParams={searchParams} />
    </Suspense>
  );
}

async function TutorFormWithParams({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <TutorForm error={error} />;
}
