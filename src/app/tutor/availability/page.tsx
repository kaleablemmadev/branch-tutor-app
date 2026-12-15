import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, CalendarClock } from 'lucide-react';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { saveAvailability } from './actions';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
async function AvailabilityContent({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor/availability');
  const { rows: subs } = await pool.query<{ id: string }>(`SELECT id FROM "TelegramSubscriber" WHERE "telegramId" = $1 AND "subCity" IS NOT NULL`, [Number(session.telegramId)]);
  if (!subs[0]) redirect('/register/tutor');
  const { rows } = await pool.query<{ dayOfWeek: number; startTime: string; endTime: string }>(
    `SELECT "dayOfWeek", to_char("startTime", 'HH24:MI') AS "startTime", to_char("endTime", 'HH24:MI') AS "endTime" FROM "TutorAvailability" WHERE "subscriberId" = $1 ORDER BY "dayOfWeek"`, [subs[0].id]);
  const saved = new Map(rows.map((r) => [r.dayOfWeek, r]));
  const params = await searchParams;
  return <main className="wide space-y-6 pb-20">
    <Link href="/tutor" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Back to offers</Link>
    <header className="space-y-2"><div className="flex items-center gap-2 text-primary"><CalendarClock className="h-5 w-5" /><span className="text-sm font-medium">Tutor availability</span></div><h1 className="text-3xl font-semibold tracking-tight">When can you teach?</h1><p className="text-sm text-muted-foreground">Set your usual weekly hours in Ethiopia time. Update them whenever your schedule changes.</p></header>
    {params.saved === '1' ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Your weekly availability was saved.</p> : null}
    {params.error === 'time' ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">Choose valid times. The end time must be later than the start time.</p> : null}
    <form action={saveAvailability} className="space-y-3">
      {DAYS.map((day, index) => { const current = saved.get(index); return <Card key={day}><CardContent className="grid gap-3 p-4 sm:grid-cols-[1fr_1fr_1fr] sm:items-center">
        <label className="flex items-center gap-3 font-medium"><input type="checkbox" name={`enabled-${index}`} defaultChecked={Boolean(current)} className="h-4 w-4 accent-primary" />{day}</label>
        <label className="space-y-1 text-xs text-muted-foreground">From<input type="time" name={`start-${index}`} defaultValue={current?.startTime ?? '08:00'} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground" /></label>
        <label className="space-y-1 text-xs text-muted-foreground">Until<input type="time" name={`end-${index}`} defaultValue={current?.endTime ?? '17:00'} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground" /></label>
      </CardContent></Card>; })}
      <Button type="submit" size="lg" className="w-full sm:w-auto">Save availability</Button>
    </form>
    <p className="text-xs text-muted-foreground">Unchecked days are unavailable. Overnight ranges are not supported; split them across days.</p>
  </main>;
}
export default function TutorAvailabilityPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  return <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading availability…</p>}><AvailabilityContent searchParams={searchParams} /></Suspense>;
}
