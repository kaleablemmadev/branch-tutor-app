import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, Clock3 } from 'lucide-react';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

async function RecentOffers() {
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor/recent');
  const { rows } = await pool.query<{ offerId: string; title: string; subCity: string; status: string; viewedAt: Date; monthlySalaryEtb: number }>(
    `SELECT t.id AS "offerId", t.title, t."subCity", t.status, v."viewedAt", t."monthlySalaryEtb"
     FROM "TutorRecentOfferView" v JOIN "TelegramSubscriber" s ON s.id = v."subscriberId"
     JOIN "TutoringOffer" t ON t.id = v."offerId" JOIN "Organization" o ON o.id = t."organizationId"
     WHERE s."telegramId" = $1 AND o.status IN ('ACTIVE', 'TRIAL')
     ORDER BY v."viewedAt" DESC LIMIT 30`, [Number(session.telegramId)]);
  return <main className="wide space-y-6 pb-20">
    <Link href="/tutor" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Back to offers</Link>
    <header className="space-y-2"><div className="flex items-center gap-2 text-primary"><Clock3 className="h-5 w-5" /><span className="text-sm font-medium">Your activity</span></div><h1 className="text-3xl font-semibold tracking-tight">Recently viewed</h1><p className="text-sm text-muted-foreground">Offers you opened recently, newest first.</p></header>
    {!rows.length ? <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">Offers you open will appear here.</CardContent></Card> : <ul className="grid gap-3 sm:grid-cols-2">{rows.map((row) => <li key={row.offerId}><Card className="h-full"><CardContent className="space-y-2 p-4">
      <div className="flex items-start justify-between gap-2"><Link href={`/tutor/offers/${row.offerId}`} className="font-semibold underline-offset-4 hover:underline">{row.title}</Link><Badge variant={row.status === 'OPEN' ? 'success' : 'secondary'}>{row.status.toLowerCase()}</Badge></div>
      <p className="text-sm text-muted-foreground">{row.subCity} · {row.monthlySalaryEtb.toLocaleString()} ETB/month</p><p className="text-xs text-muted-foreground">Viewed {new Date(row.viewedAt).toLocaleString('en-GB')}</p>
    </CardContent></Card></li>)}</ul>}
  </main>;
}
export default function RecentOffersPage() { return <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading recently viewed offers…</p>}><RecentOffers /></Suspense>; }
