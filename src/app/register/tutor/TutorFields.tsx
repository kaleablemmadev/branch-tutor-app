'use client';

import { useMemo, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { MapPin, Sparkles, Clock, Compass, BookOpen, UserRound, Wallet } from 'lucide-react';

type Sefer = { id: string; name: string; subCity: string };

type Props = {
  subCities: readonly string[];
  grades: readonly string[];
  sefers: Sefer[];
  current: { subCity: string; grades: string[]; seferId: string | null; pendingSefer: string | null; subjects: string[]; gender: string | null; minSalaryEtb: number | null; phoneNumber: string | null } | null;
  salaries: readonly number[];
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

// Steps 1-3. Picking a sub-city narrows the sefer list to that sub-city only.
export default function TutorFields({ subCities, grades, sefers, current, salaries }: Props) {
  const [subCity, setSubCity] = useState<string | null>(current?.subCity ?? null);
  const initialSefer = sefers.find((s) => s.id === current?.seferId && s.subCity === current?.subCity);
  const [seferId, setSeferId] = useState<string>(initialSefer?.id ?? '');

  const cityOptions = useMemo(() => (subCity ? sefers.filter((s) => s.subCity === subCity) : []), [sefers, subCity]);

  function chooseSubCity(city: string) {
    setSubCity(city);
    // A sefer from another sub-city no longer applies, so it is cleared.
    if (!sefers.some((s) => s.id === seferId && s.subCity === city)) setSeferId('');
  }

  return (
    <>
      <Step n={1} title="Which sub-city do you teach in?">
        <div className="grid grid-cols-2 gap-2">
          {subCities.map((city) => (
            <label key={city} className="group cursor-pointer">
              <input
                type="radio"
                name="subCity"
                value={city}
                required
                checked={subCity === city}
                onChange={() => chooseSubCity(city)}
                className="peer sr-only"
              />
              <span className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-3 text-sm transition-all group-hover:border-primary/50 peer-checked:border-primary peer-checked:bg-accent peer-checked:text-accent-foreground peer-checked:shadow-sm peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
                <MapPin className="h-4 w-4 shrink-0 opacity-60" /> {city}
              </span>
            </label>
          ))}
        </div>
      </Step>

      <Step n={2} title="Which grades do you teach?">
        <div className="grid grid-cols-3 gap-2">
          {grades.map((grade) => (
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
            <p className="text-sm text-muted-foreground">
              {subCity ? `Sefers in ${subCity}. Used to order offers near you.` : 'Choose a sub-city first to see its sefers.'}
            </p>
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 shrink-0 text-muted-foreground" />
              <select
                name="seferId"
                value={seferId}
                onChange={(e) => setSeferId(e.target.value)}
                disabled={!subCity}
                className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                <option value="">{subCity ? 'No sefer' : 'Pick a sub-city first'}</option>
                {cityOptions.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            {subCity && cityOptions.length === 0 ? <p className="text-xs text-muted-foreground">No approved sefers here yet. You can propose one below.</p> : null}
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
      <Step n={4} title="Subjects (optional)">
        <Card>
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 shrink-0 text-muted-foreground" />
              <Input name="subjects" defaultValue={current?.subjects.join(', ') ?? ''} placeholder="Mathematics, Physics" maxLength={600} />
            </div>
            <p className="text-xs text-muted-foreground">Separate with commas. Up to 12. Leave empty to get offers for any subject.</p>
          </CardContent>
        </Card>
      </Step>

      <Step n={5} title="Gender (optional)">
        <div className="grid grid-cols-3 gap-2">
          {[{ v: '', l: 'Not set' }, { v: 'MALE', l: 'Male' }, { v: 'FEMALE', l: 'Female' }].map((g) => (
            <label key={g.v || 'none'} className="group cursor-pointer">
              <input type="radio" name="gender" value={g.v} defaultChecked={(current?.gender ?? '') === g.v} className="peer sr-only" />
              <span className="flex items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-2 py-2.5 text-sm transition-all group-hover:border-primary/50 peer-checked:border-primary peer-checked:bg-accent peer-checked:text-accent-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
                <UserRound className="h-4 w-4 opacity-60" /> {g.l}
              </span>
            </label>
          ))}
        </div>
      </Step>

      <Step n={7} title="Your phone number">
        <Card>
          <CardContent className="space-y-2 p-4">
            <Input name="phoneNumber" inputMode="tel" defaultValue={current?.phoneNumber ?? ''} placeholder="0911 234 567" />
            <p className="text-xs text-muted-foreground">Needed to apply. It is shared with a business only after it accepts your application.</p>
          </CardContent>
        </Card>
      </Step>

      <Step n={6} title="Lowest monthly salary (optional)">
        <Card>
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 shrink-0 text-muted-foreground" />
              <select name="minSalary" defaultValue={current?.minSalaryEtb ?? 'any'} className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
                <option value="any">Any salary</option>
                {salaries.map((v) => (
                  <option key={v} value={v}>{v.toLocaleString()}+ ETB</option>
                ))}
              </select>
            </div>
          </CardContent>
        </Card>
      </Step>
    </>
  );
}
