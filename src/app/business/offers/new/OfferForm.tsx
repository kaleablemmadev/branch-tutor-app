'use client';

import { useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, Clock3, GraduationCap, MapPin, Wallet } from 'lucide-react';
import Link from 'next/link';
import { createOffer } from './actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';

type Sefer = { id: string; name: string; subCity: string };

const ERROR_TEXT: Record<string, string> = {
  grades: 'Choose at least one grade.',
  subjects: 'Add between 1 and 12 subjects. Each subject can be up to 60 characters.',
  area: 'Choose a valid sub-city.',
  sefer: 'That sefer is no longer available for this sub-city. Please choose again.',
  location: 'Enter a specific location with at least 2 characters.',
  sessions: 'Choose 2, 3, 4 or 5 sessions per week.',
  salary: 'Enter a valid whole-number salary within the allowed range.',
  hours: 'Session length must be between 1 and 8 hours, in 15-minute steps.',
  gender: 'Choose Male, Female, or No preference for this offer.',
};

export default function OfferForm({ sefers, error }: { sefers: Sefer[]; error?: string }) {
  const [subCity, setSubCity] = useState('');
  const [salaryUnit, setSalaryUnit] = useState<'MONTH' | 'HOUR'>('MONTH');
  const citySefers = useMemo(() => sefers.filter((s) => s.subCity === subCity), [sefers, subCity]);

  return (
    <form action={createOffer} className="space-y-5">
      {error && ERROR_TEXT[error] ? (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
          {ERROR_TEXT[error]}
        </div>
      ) : null}

      <Card>
        <CardHeader className="pb-3">
          <div className="mb-1 flex h-10 w-10 items-center justify-center rounded-2xl bg-accent text-accent-foreground"><GraduationCap className="h-5 w-5" /></div>
          <CardTitle>Teaching requirements</CardTitle>
          <CardDescription>Tell tutors what subjects and grade levels you need covered.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <fieldset className="space-y-3">
            <legend className="text-sm font-medium">Grade levels <span className="text-rose-600">*</span></legend>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {GRADES.map((grade) => (
                <label key={grade} className="group cursor-pointer">
                  <input type="checkbox" name="grades" value={grade} className="peer sr-only" />
                  <span className="flex min-h-10 items-center justify-center rounded-xl border border-border bg-background px-2 py-2 text-sm transition hover:border-primary/50 peer-checked:border-primary peer-checked:bg-accent peer-checked:font-semibold peer-checked:text-accent-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
                    {grade}
                  </span>
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">Select every grade this tutor should teach.</p>
          </fieldset>

          <div className="space-y-2">
            <Label htmlFor="subjects" className="flex items-center gap-2"><BookOpen className="h-4 w-4 text-primary" /> Subjects <span className="text-rose-600">*</span></Label>
            <Input id="subjects" name="subjects" required maxLength={720} placeholder="Mathematics, Physics, Chemistry" />
            <p className="text-xs text-muted-foreground">Separate subjects with commas. Up to 12 subjects, 60 characters each.</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <div className="mb-1 flex h-10 w-10 items-center justify-center rounded-2xl bg-accent text-accent-foreground"><MapPin className="h-5 w-5" /></div>
          <CardTitle>Teaching location</CardTitle>
          <CardDescription>Help tutors understand where the lessons will take place.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="subCity">Sub-city <span className="text-rose-600">*</span></Label>
            <select id="subCity" name="subCity" required value={subCity} onChange={(e) => setSubCity(e.target.value)} className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/20">
              <option value="">Choose a sub-city</option>
              {SUB_CITIES.map((city) => <option key={city} value={city}>{city}</option>)}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="seferId">Sefer <span className="text-muted-foreground font-normal">(optional)</span></Label>
            <select id="seferId" name="seferId" disabled={!subCity} className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/20 disabled:opacity-50">
              <option value="">No specific sefer</option>
              {citySefers.map((sefer) => <option key={sefer.id} value={sefer.id}>{sefer.name}</option>)}
            </select>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="locationDetail">Specific location <span className="text-rose-600">*</span></Label>
            <Input id="locationDetail" name="locationDetail" required minLength={2} maxLength={40} placeholder="e.g. Atlas, Megenagna, near Edna Mall" />
            <p className="text-xs text-muted-foreground">New locations are saved for admin review and can still be used on this offer.</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <div className="mb-1 flex h-10 w-10 items-center justify-center rounded-2xl bg-accent text-accent-foreground"><Wallet className="h-5 w-5" /></div>
          <CardTitle>Schedule and compensation</CardTitle>
          <CardDescription>Set a clear schedule and salary so tutors can decide confidently.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="sessionsPerWeek">Sessions per week</Label>
              <select id="sessionsPerWeek" name="sessionsPerWeek" defaultValue="3" className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/20">
                {[2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} days per week</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="sessionHours" className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-primary" /> Hours per session</Label>
              <Input id="sessionHours" name="sessionHours" type="number" min="1" max="8" step="0.25" defaultValue="2" required />
              <p className="text-xs text-muted-foreground">1 to 8 hours, in 15-minute steps.</p>
            </div>
          </div>

          <fieldset className="space-y-3">
            <legend className="text-sm font-medium">Salary basis</legend>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-secondary p-1">
              <button type="button" onClick={() => setSalaryUnit('MONTH')} className={`rounded-lg px-3 py-2.5 text-sm font-medium transition ${salaryUnit === 'MONTH' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>Monthly</button>
              <button type="button" onClick={() => setSalaryUnit('HOUR')} className={`rounded-lg px-3 py-2.5 text-sm font-medium transition ${salaryUnit === 'HOUR' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>Hourly</button>
            </div>
            <input type="hidden" name="salaryUnit" value={salaryUnit} />
            <div className="space-y-2">
              <Label htmlFor="salaryAmountEtb">{salaryUnit === 'MONTH' ? 'Monthly salary (ETB)' : 'Hourly rate (ETB)'}</Label>
              <Input id="salaryAmountEtb" name="salaryAmountEtb" type="number" min={salaryUnit === 'MONTH' ? 500 : 50} max={salaryUnit === 'MONTH' ? 20000 : 5000} step="1" required placeholder={salaryUnit === 'MONTH' ? 'e.g. 4000' : 'e.g. 300'} />
              <p className="text-xs text-muted-foreground">{salaryUnit === 'MONTH' ? 'Allowed range: 500–20,000 ETB per month.' : 'Allowed range: 50–5,000 ETB per hour.'}</p>
            </div>
          </fieldset>

          <div className="space-y-2">
            <Label htmlFor="preferredTutorGender">Preferred tutor gender <span className="text-rose-600">*</span></Label>
            <select id="preferredTutorGender" name="preferredTutorGender" required defaultValue="" className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/20">
              <option value="" disabled>Choose a preference</option>
              <option value="ANY">No preference</option>
              <option value="MALE">Male</option>
              <option value="FEMALE">Female</option>
            </select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle>Additional requirements</CardTitle>
          <CardDescription>Optional details about experience, teaching style or other expectations.</CardDescription>
        </CardHeader>
        <CardContent>
          <textarea name="requirements" maxLength={200} rows={3} placeholder="e.g. At least two years of teaching experience…" className="w-full resize-y rounded-xl border border-input bg-background px-3 py-3 text-sm outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-ring/20" />
          <p className="mt-2 text-xs text-muted-foreground">Up to 200 characters.</p>
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <Button asChild variant="outline"><Link href="/business"><ArrowLeft className="h-4 w-4" /> Back to dashboard</Link></Button>
        <Button type="submit" size="lg" className="sm:min-w-48">Publish offer</Button>
      </div>
    </form>
  );
}
