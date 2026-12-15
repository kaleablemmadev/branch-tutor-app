import { createHash } from 'node:crypto';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import { pool } from '@/lib/db';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { submitExternalTutorApplication } from './actions';

async function ExternalApplicationContent({ params, searchParams }: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  await connection();
  const { token } = await params;
  const { error } = await searchParams;
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) notFound();
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const { rows } = await pool.query<{
    title: string; name: string; subCity: string; locationDetail: string | null;
    gradeLevels: string[]; subjects: string[]; monthlySalaryEtb: number; salaryUnit: string; salaryAmountEtb: number | null;
  }>(
    `SELECT t.title, o.name, t."subCity", t."locationDetail", t."gradeLevels", t.subjects,
            t."monthlySalaryEtb", t."salaryUnit", t."salaryAmountEtb"
     FROM "ExternalTutorInvite" i
     JOIN "TutoringOffer" t ON t.id = i."offerId"
     JOIN "Organization" o ON o.id = t."organizationId"
     WHERE i."tokenHash" = $1 AND i."expiresAt" > now()
       AND i."revokedAt" IS NULL AND i."usedAt" IS NULL
       AND t.status = 'OPEN' AND o.status IN ('ACTIVE','TRIAL')
     LIMIT 1`,
    [tokenHash],
  );
  if (!rows[0]) notFound();
  const offer = rows[0];

  return (
    <main className="mx-auto w-full max-w-2xl space-y-6 px-4 py-8 sm:py-12">
      <header className="space-y-2">
        <p className="text-sm font-semibold text-primary">Branch Tutor · Tutor application</p>
        <h1 className="text-3xl font-semibold tracking-tight">Apply for this tutoring opportunity</h1>
        <p className="text-sm text-muted-foreground">You do not need a Branch Tutor account to apply using this invitation.</p>
      </header>
      <Card>
        <CardHeader><CardTitle>{offer.title}</CardTitle><p className="text-sm text-muted-foreground">{offer.name} · {offer.subCity}{offer.locationDetail ? ` · ${offer.locationDetail}` : ''}</p></CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p><strong>Grades:</strong> {offer.gradeLevels.join(', ')}</p>
          <p><strong>Subjects:</strong> {offer.subjects.join(', ')}</p>
          <p><strong>Compensation:</strong> {Number(offer.salaryAmountEtb ?? offer.monthlySalaryEtb).toLocaleString()} ETB / {offer.salaryUnit === 'HOUR' ? 'hour' : 'month'}</p>
        </CardContent>
      </Card>
      <form action={submitExternalTutorApplication} className="space-y-5">
        <input type="hidden" name="token" value={token} />
        {error === 'invalid' ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">Please check your details, select at least one grade and subject, and provide consent.</p> : null}
        {error === 'duplicate' ? <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">An application with this phone number already exists for this offer.</p> : null}
        <Card>
          <CardHeader><CardTitle>Your details</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2"><Label htmlFor="fullName">Full name</Label><Input id="fullName" name="fullName" required minLength={2} maxLength={80} autoComplete="name" /></div>
            <div className="space-y-2"><Label htmlFor="phoneNumber">Phone number</Label><Input id="phoneNumber" name="phoneNumber" required inputMode="tel" autoComplete="tel" placeholder="+2519XXXXXXXX" /></div>
            <div className="space-y-2"><Label htmlFor="subCity">Sub-city</Label><select id="subCity" name="subCity" required className="h-11 w-full rounded-xl border bg-background px-3 text-sm"><option value="">Choose your sub-city</option>{SUB_CITIES.map(area => <option key={area} value={area}>{area}</option>)}</select></div>
            <div className="space-y-2"><Label htmlFor="gender">Gender (optional)</Label><select id="gender" name="gender" defaultValue="" className="h-11 w-full rounded-xl border bg-background px-3 text-sm"><option value="">Prefer not to say</option><option value="MALE">Male</option><option value="FEMALE">Female</option></select></div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Teaching profile</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <fieldset className="space-y-2"><legend className="text-sm font-medium">Grades you can teach</legend><div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{GRADES.map(grade => <label key={grade} className="flex items-center gap-2 rounded-lg border p-2 text-sm"><input type="checkbox" name="grades" value={grade} />{grade}</label>)}</div></fieldset>
            <div className="space-y-2"><Label htmlFor="subjects">Subjects</Label><Input id="subjects" name="subjects" required maxLength={720} placeholder="Mathematics, Physics, Chemistry" /><p className="text-xs text-muted-foreground">Separate subjects with commas.</p></div>
            <div className="space-y-2"><Label htmlFor="experience">Teaching experience (optional)</Label><textarea id="experience" name="experience" maxLength={500} rows={3} className="w-full rounded-xl border bg-background px-3 py-2 text-sm" placeholder="Briefly describe your experience." /></div>
            <div className="space-y-2"><Label htmlFor="message">Message to the business (optional)</Label><textarea id="message" name="message" maxLength={500} rows={3} className="w-full rounded-xl border bg-background px-3 py-2 text-sm" placeholder="Why are you a good fit for this opportunity?" /></div>
          </CardContent>
        </Card>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="consent" required className="mt-1" /><span>I agree that Branch Tutor may share the information I provided with the business that posted this opportunity so they can review my application.</span></label>
        <Button type="submit" size="lg" className="w-full">Submit application</Button>
        <p className="text-center text-xs text-muted-foreground">This invitation can be used once and expires after 14 days.</p>
      </form>
    </main>
  );
}

export default function ExternalApplicationPage({ params, searchParams }: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Suspense fallback={<main className="mx-auto max-w-2xl p-8 text-sm text-muted-foreground">Loading application…</main>}>
      <ExternalApplicationContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
