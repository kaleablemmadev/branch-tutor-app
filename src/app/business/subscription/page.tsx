import { connection } from 'next/server';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, CreditCard, CalendarClock } from 'lucide-react';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { getBusinessAccess } from '@/lib/business-access';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

async function BusinessSubscriptionContent() {
  await connection();
  const session = await getSession();
  if (!session) redirect('/signin?next=/business/subscription');
  const access = await getBusinessAccess(session.telegramId);
  if (!access?.isOwner) redirect('/business');
  const { rows } = await pool.query<{ id: string; plan: string; priceEtb: number; paidAt: Date; startsAt: Date; endsAt: Date; status: string; premiumUsed: number }>(
    `SELECT id, plan, "priceEtb", "paidAt", "startsAt", "endsAt", status, "premiumUsed"
     FROM "Subscription" WHERE "organizationId" = $1
     ORDER BY "startsAt" DESC LIMIT 10`,
    [access.organizationId],
  );
  const now = Date.now();
  const current = rows.find((r) => r.status === 'ACTIVE' && new Date(r.endsAt).getTime() > now);
  return (
    <main className="wide max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-3"><div><p className="text-sm font-medium text-primary">Business workspace</p><h1 className="text-3xl font-semibold tracking-tight">Subscription</h1><p className="mt-1 text-sm text-muted-foreground">View your current plan and payment history.</p></div><Button asChild variant="outline" size="sm"><Link href="/business"><ArrowLeft className="h-4 w-4" /> Workspace</Link></Button></div>
      <Card><CardContent className="space-y-3 p-5"><div className="flex items-center justify-between"><p className="font-semibold flex items-center gap-2"><CreditCard className="h-5 w-5"/> Current plan</p><Badge variant={current ? 'success' : access.status === 'TRIAL' ? 'warning' : 'secondary'}>{current ? 'Active' : access.status === 'TRIAL' ? 'Trial' : 'No active subscription'}</Badge></div>
        {current ? <><p className="text-2xl font-semibold">{current.plan} · {Number(current.priceEtb).toLocaleString()} ETB</p><p className="text-sm text-muted-foreground">Started {new Date(current.startsAt).toLocaleDateString('en-GB')} · Expires {new Date(current.endsAt).toLocaleDateString('en-GB')}</p><p className="text-xs text-muted-foreground">Premium usage recorded: {current.premiumUsed}</p></> : <p className="text-sm text-muted-foreground">{access.status === 'TRIAL' ? 'Your business is currently using its trial access.' : 'No active paid subscription is recorded for this business.'} Subscription activation is currently handled by the admin.</p>}
      </CardContent></Card>
      <Card><CardContent className="space-y-4 p-5"><h2 className="font-semibold flex items-center gap-2"><CalendarClock className="h-5 w-5"/> Payment history</h2>
        {rows.length ? <ul className="divide-y">{rows.map((r) => <li key={r.id} className="flex items-center justify-between gap-3 py-3"><div><p className="font-medium">{r.plan} · {Number(r.priceEtb).toLocaleString()} ETB</p><p className="text-xs text-muted-foreground">Paid {new Date(r.paidAt).toLocaleDateString('en-GB')} · {new Date(r.startsAt).toLocaleDateString('en-GB')} – {new Date(r.endsAt).toLocaleDateString('en-GB')}</p></div><Badge variant={r.status === 'ACTIVE' && new Date(r.endsAt).getTime() > now ? 'success' : 'secondary'}>{r.status === 'ACTIVE' && new Date(r.endsAt).getTime() <= now ? 'expired' : r.status.toLowerCase()}</Badge></li>)}</ul> : <p className="text-sm text-muted-foreground">No subscription payments found.</p>}
      </CardContent></Card>
    </main>
  );
}

export default function BusinessSubscriptionPage() {
  return <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}><BusinessSubscriptionContent /></Suspense>;
}
