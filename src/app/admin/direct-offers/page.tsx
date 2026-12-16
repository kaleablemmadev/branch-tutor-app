import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { SUB_CITIES } from '@/lib/areas';
import { GRADES } from '@/lib/curriculum';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { createDirectOffer, closeDirectOffer } from './actions';

// NextTutor's own offers (organization 'nexttutor-direct'). The bot's alert loop delivers them to matching tutors.
const DIRECT_ORG_ID = 'nexttutor-direct';

export default function DirectOffersPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-6 p-5">
      <Link href="/admin" className="text-sm text-emerald-700 underline">← Admin</Link>
      <h1 className="text-2xl font-semibold">Direct offers</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <DirectOffersContent />
      </Suspense>
    </main>
  );
}

async function DirectOffersContent() {
  await connection();
  const session = await getSession();
  const adminId = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);
  if (!session || !adminId || Number(session.telegramId) !== adminId) notFound();

  const { rows } = await pool.query<{
    id: string; title: string; subCity: string; salaryAmountEtb: number; salaryUnit: string;
    monthlySalaryEtb: number; postedAt: Date; applied: number; tooFar: number; lowSalary: number;
  }>(
    `SELECT t.id, t.title, t."subCity", t."salaryAmountEtb", t."salaryUnit", t."monthlySalaryEtb", t."postedAt",
            (SELECT count(*)::int FROM "OfferApplication" a WHERE a."offerId" = t.id) AS applied,
            (SELECT count(*)::int FROM "OfferResponse" r WHERE r."offerId" = t.id AND r.kind = 'TOO_FAR') AS "tooFar",
            (SELECT count(*)::int FROM "OfferResponse" r WHERE r."offerId" = t.id AND r.kind = 'LOW_SALARY') AS "lowSalary"
       FROM "TutoringOffer" t
      WHERE t."organizationId" = $1 AND t.status = 'OPEN'
      ORDER BY t."postedAt" DESC
      LIMIT 50`,
    [DIRECT_ORG_ID],
  );

  const inputClass = 'w-full rounded-md border border-input bg-background px-3 py-2 text-sm';

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-4 p-5">
          <p className="font-semibold">Post a direct offer</p>
          <p className="text-sm text-muted-foreground">Matching tutors receive it through the bot within about 30 seconds.</p>
          <form action={createDirectOffer} className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm sm:col-span-2">Sub-city
              <select name="subCity" required className={inputClass}>
                <option value="">Choose…</option>
                {SUB_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-sm">Grades (hold Ctrl to pick, or type comma-separated)
              <input name="grades" required list="grade-options" placeholder="e.g. Grade 9, Grade 10" className={inputClass} />
              <datalist id="grade-options">{GRADES.map((g) => <option key={g} value={g} />)}</datalist>
            </label>
            <label className="space-y-1 text-sm">Subjects (comma-separated)
              <input name="subjects" required placeholder="e.g. Math, Physics" className={inputClass} />
            </label>
            <label className="space-y-1 text-sm">Pay
              <input name="amount" type="number" min={1} required className={inputClass} />
            </label>
            <label className="space-y-1 text-sm">Pay basis
              <select name="unit" className={inputClass}>
                <option value="MONTH">Per month</option>
                <option value="HOUR">Per hour</option>
              </select>
            </label>
            <label className="space-y-1 text-sm">Sessions per week
              <input name="sessionsPerWeek" type="number" min={1} max={14} required className={inputClass} />
            </label>
            <label className="space-y-1 text-sm">Hours per session
              <input name="sessionHours" type="number" min={1} max={8} required className={inputClass} />
            </label>
            <label className="space-y-1 text-sm">Preferred tutor gender
              <select name="gender" className={inputClass}>
                <option value="">No preference</option>
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
              </select>
            </label>
            <label className="space-y-1 text-sm">Contact username (optional)
              <input name="contact" placeholder="@username" className={inputClass} />
            </label>
            <label className="space-y-1 text-sm sm:col-span-2">Location detail (optional)
              <input name="locationDetail" maxLength={200} className={inputClass} />
            </label>
            <label className="space-y-1 text-sm sm:col-span-2">Requirements (optional)
              <textarea name="requirements" maxLength={500} rows={3} className={inputClass} />
            </label>
            <div className="sm:col-span-2">
              <Button type="submit">Post direct offer</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 p-5">
          <p className="font-semibold">Open direct offers ({rows.length})</p>
          {rows.length === 0 ? <p className="text-sm text-muted-foreground">No open direct offers.</p> : null}
          {rows.map((o) => (
            <div key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
              <div className="min-w-0 space-y-1">
                <p className="font-medium">{o.title}</p>
                <p className="text-xs text-muted-foreground">
                  {o.subCity} · {o.salaryAmountEtb} ETB {o.salaryUnit === 'HOUR' ? 'per hour' : 'per month'} · ≈{o.monthlySalaryEtb} ETB/month
                </p>
                <p className="text-xs text-muted-foreground">
                  Applied {o.applied} · Too far {o.tooFar} · Low salary {o.lowSalary}
                </p>
              </div>
              <form action={closeDirectOffer}>
                <input type="hidden" name="id" value={o.id} />
                <Button type="submit" variant="outline" size="sm">Close</Button>
              </form>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
