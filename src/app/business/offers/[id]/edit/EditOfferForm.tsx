'use client';

import Link from 'next/link';
import { updateOffer } from '../actions';
import { GRADES } from '@/lib/curriculum';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export type EditableOffer = {
  id: string;
  title: string;
  gradeLevels: string[];
  subjects: string[];
  locationDetail: string;
  sessionsPerWeek: number;
  sessionHours: number;
  salaryUnit: 'MONTH' | 'HOUR';
  salaryAmountEtb: number;
  preferredTutorGender: string | null;
  requirements: string | null;
};

export default function EditOfferForm({ offer, error }: { offer: EditableOffer; error?: string }) {
  return (
    <form action={updateOffer} className="space-y-5">
      <input type="hidden" name="offerId" value={offer.id} />
      {error === 'invalid' ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">Check the required fields and salary limits, then try again.</p> : null}
      <Card>
        <CardHeader><CardTitle>Offer details</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2"><Label htmlFor="title">Offer title</Label><Input id="title" name="title" required minLength={3} maxLength={80} defaultValue={offer.title} /></div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Grades</legend>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {GRADES.map((grade) => <label key={grade} className="flex items-center gap-2 rounded-lg border p-2 text-sm"><input type="checkbox" name="grades" value={grade} defaultChecked={offer.gradeLevels.includes(grade)} />{grade}</label>)}
            </div>
          </fieldset>
          <div className="space-y-2"><Label htmlFor="subjects">Subjects</Label><Input id="subjects" name="subjects" required maxLength={720} defaultValue={offer.subjects.join(', ')} /></div>
          <div className="space-y-2"><Label htmlFor="locationDetail">Specific location</Label><Input id="locationDetail" name="locationDetail" required minLength={2} maxLength={80} defaultValue={offer.locationDetail} /></div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Schedule and salary</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2"><Label htmlFor="sessionsPerWeek">Sessions per week</Label><select id="sessionsPerWeek" name="sessionsPerWeek" defaultValue={offer.sessionsPerWeek} className="h-11 w-full rounded-xl border bg-background px-3 text-sm">{[2,3,4,5].map(n => <option key={n} value={n}>{n}</option>)}</select></div>
          <div className="space-y-2"><Label htmlFor="sessionHours">Hours per session</Label><Input id="sessionHours" name="sessionHours" type="number" min="1" max="8" step="0.25" defaultValue={offer.sessionHours} required /></div>
          <div className="space-y-2"><Label htmlFor="salaryUnit">Salary basis</Label><select id="salaryUnit" name="salaryUnit" defaultValue={offer.salaryUnit} className="h-11 w-full rounded-xl border bg-background px-3 text-sm"><option value="MONTH">Monthly</option><option value="HOUR">Hourly</option></select></div>
          <div className="space-y-2"><Label htmlFor="salaryAmountEtb">Amount (ETB)</Label><Input id="salaryAmountEtb" name="salaryAmountEtb" type="number" min={offer.salaryUnit === 'MONTH' ? 500 : 50} step="1" defaultValue={offer.salaryAmountEtb} required /></div>
          <div className="space-y-2 sm:col-span-2"><Label htmlFor="preferredTutorGender">Preferred tutor gender</Label><select id="preferredTutorGender" name="preferredTutorGender" defaultValue={offer.preferredTutorGender ?? 'ANY'} className="h-11 w-full rounded-xl border bg-background px-3 text-sm"><option value="ANY">No preference</option><option value="MALE">Male</option><option value="FEMALE">Female</option></select></div>
          <div className="space-y-2 sm:col-span-2"><Label htmlFor="requirements">Additional requirements</Label><textarea id="requirements" name="requirements" maxLength={200} rows={3} defaultValue={offer.requirements ?? ''} className="w-full rounded-xl border bg-background px-3 py-2 text-sm" /></div>
          <p className="text-xs text-muted-foreground sm:col-span-2">Monthly salary: 500–20,000 ETB. Hourly rate: 50–5,000 ETB. Location sub-city and sefer cannot be changed after publication.</p>
        </CardContent>
      </Card>
      <div className="flex flex-wrap justify-between gap-3">
        <Button asChild variant="outline"><Link href={`/business/offers/${offer.id}`}>Cancel</Link></Button>
        <Button type="submit">Save changes</Button>
      </div>
    </form>
  );
}
