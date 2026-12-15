import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, Clock3 } from 'lucide-react';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

async function RecentOffers({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; minPay?: string }> }) {
  const params = await searchParams;
  const statusFilter = ['OPEN', 'CLOSED'].includes(params.status ?? '') ? params.status! : 'ALL';
  const searchTerm = String(params.q ?? '').trim().slice(0, 80);
  const minPayValue = Number(params.minPay);
  const minPay = Number.isFinite(minPayValue) && minPayValue > 0 ? Math.min(Math.floor(minPayValue), 1000000) : 0;
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor/recent');
  const { rows } = await pool.query<{ offerId: string; title: string; subCity: string; status: string; viewedAt: Date; monthlySalaryEtb: number }>(
    `SELECT t.id AS "offerId", t.title, t."subCity", t.status, v."viewedAt", t."monthlySalaryEtb"
     FROM "TutorRecentOfferView" v JOIN "TelegramSubscriber" s ON s.id = v."subscriberId"
     JOIN "TutoringOffer" t ON t.id = v."offerId" JOIN "Organization" o ON o.id = t."organizationId"
     WHERE s."telegramId" = $1 AND o.status IN ('ACTIVE', 'TRIAL')
       AND ($2 = 'ALL' OR ($2 = 'OPEN' AND t.status = 'OPEN') OR ($2 = 'CLOSED' AND t.status <> 'OPEN'))
       AND ($3 = '' OR t.title ILIKE '%' || $3 || '%' OR t."subCity" ILIKE '%' || $3 || '%')
       AND ($4 = 0 OR t."monthlySalaryEtb" >= $4)
     ORDER BY v."viewedAt" DESC LIMIT 100`, [Number(session.telegramId), statusFilter, searchTerm, minPay]);
  return <main className="wide space-y-6 pb-20">
    <Link href="/tutor" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Back to offers</Link>
    <header className="space-y-2"><div className="flex items-center gap-2 text-primary"><Clock3 className="h-5 w-5" /><span className="text-sm font-medium">Your activity</span></div><h1 className="text-3xl font-semibold tracking-tight">Recently viewed</h1><p className="text-sm text-muted-foreground">Offers you opened recently, newest first.</p></header>
    <form method="get" className="grid gap-2 rounded-xl border p-3 sm:grid-cols-[1fr_160px_190px_auto]">
      <input type="search" name="q" defaultValue={searchTerm} maxLength={80} placeholder="Search offer or area…" className="h-10 min-w-0 rounded-lg border border-input bg-background px-3 text-sm"/>
      <select name="status" defaultValue={statusFilter} className="h-10 rounded-lg border border-input bg-background px-3 text-sm"><option value="ALL">All offers</option><option value="OPEN">Open only</option><option value="CLOSED">Closed or filled</option></select>
      <input type="number" name="minPay" min="0" max="1000000" step="100" defaultValue={minPay || ''} placeholder="Minimum ETB/month" aria-label="Minimum monthly pay in ETB" className="h-10 rounded-lg border border-input bg-background px-3 text-sm"/>
      <button type="submit" className="h-10 rounded-lg border px-4 text-sm font-medium hover:bg-muted">Filter</button>
    </form>
    <p className="text-xs text-muted-foreground">{rows.length} matching recently viewed offer{rows.length === 1 ? '' : 's'}{rows.length === 100 ? ' · latest 100' : ''}</p>
    {!rows.length ? <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">Offers you open will appear here.</CardContent></Card> : <ul className="grid gap-3 sm:grid-cols-2">{rows.map((row) => <li key={row.offerId}><Card className="h-full"><CardContent className="space-y-2 p-4">
      <div className="flex items-start justify-between gap-2"><Link href={`/tutor/offers/${row.offerId}`} className="font-semibold underline-offset-4 hover:underline">{row.title}</Link><Badge variant={row.status === 'OPEN' ? 'success' : 'secondary'}>{row.status.toLowerCase()}</Badge></div>
      <p className="text-sm text-muted-foreground">{row.subCity} · {row.monthlySalaryEtb.toLocaleString()} ETB/month</p><p className="text-xs text-muted-foreground">Viewed {new Date(row.viewedAt).toLocaleString('en-GB')}</p>
    </CardContent></Card></li>)}</ul>}
  </main>;
}
export default function RecentOffersPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) { return <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading recently viewed offers…</p>}><RecentOffers searchParams={searchParams} /></Suspense>; }
