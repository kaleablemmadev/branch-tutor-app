import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, Bell } from 'lucide-react';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type NotificationRow = {
  id: string;
  type: string;
  offerId: string | null;
  gradeLevel: string | null;
  title: string | null;
  subCity: string | null;
  salaryUnit: string | null;
  salaryAmountEtb: number | null;
  monthlySalaryEtb: number | null;
  status: 'QUEUED' | 'SENT' | 'ANSWERED' | string;
  createdAt: Date;
};

async function TutorNotificationsContent({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; minPay?: string }> }) {
  const params = await searchParams;
  const statusFilter = ['QUEUED', 'SENT', 'ANSWERED'].includes(params.status ?? '') ? params.status! : 'ALL';
  const searchTerm = String(params.q ?? '').trim().slice(0, 80);
  const minPayValue = Number(params.minPay);
  const minPay = Number.isFinite(minPayValue) && minPayValue > 0 ? Math.min(Math.floor(minPayValue), 1000000) : 0;
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor/notifications');

  const { rows } = await pool.query<NotificationRow>(
    `SELECT n.id, n.type, n.payload->>'offerId' AS "offerId",
            n.payload->>'gradeLevel' AS "gradeLevel",
            CASE WHEN n.type = 'PARENT_INTRODUCTION' THEN 'Your tutor profile was shared with a parent' ELSE t.title END AS title,
            COALESCE(t."subCity", n.payload->>'subCity') AS "subCity",
            t."salaryUnit", t."salaryAmountEtb", t."monthlySalaryEtb", n.status, n."createdAt"
     FROM "AppNotification" n
     JOIN "TelegramSubscriber" s ON s.id = n."subscriberId"
     LEFT JOIN "TutoringOffer" t ON t.id = n.payload->>'offerId'
     WHERE s."telegramId" = $1 AND n.type IN ('OFFER', 'PARENT_INTRODUCTION')
       AND ($2 = 'ALL' OR n.status = $2)
       AND ($3 = '' OR (CASE WHEN n.type = 'PARENT_INTRODUCTION' THEN 'Your tutor profile was shared with a parent' ELSE COALESCE(t.title, 'Tutoring offer') END) ILIKE '%' || $3 || '%'
            OR COALESCE(t."subCity", n.payload->>'subCity', '') ILIKE '%' || $3 || '%'
            OR COALESCE(n.payload->>'gradeLevel', '') ILIKE '%' || $3 || '%')
       AND ($4 = 0 OR (n.type = 'OFFER' AND t."monthlySalaryEtb" >= $4))
     ORDER BY n."createdAt" DESC
     LIMIT 100`,
    [Number(session.telegramId), statusFilter, searchTerm, minPay],
  );

  return (
    <main className="wide space-y-6 pb-16">
      <Link href="/tutor" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to offers
      </Link>
      <header className="space-y-2">
        <h1 className="flex items-center gap-2 text-3xl font-semibold tracking-tight"><Bell className="h-7 w-7 text-primary" /> Notification centre</h1>
        <p className="text-sm text-muted-foreground">Offer alerts and updates when an agency shares your profile with a parent.</p>
      </header>

      <form method="get" className="grid gap-2 rounded-xl border p-3 sm:grid-cols-[1fr_160px_190px_auto]">
        <input type="search" name="q" defaultValue={searchTerm} maxLength={80} placeholder="Search offer or area…" className="h-10 min-w-0 rounded-lg border border-input bg-background px-3 text-sm"/>
        <select name="status" defaultValue={statusFilter} className="h-10 rounded-lg border border-input bg-background px-3 text-sm"><option value="ALL">All statuses</option><option value="QUEUED">Waiting</option><option value="SENT">Delivered</option><option value="ANSWERED">Responded</option></select>
        <input type="number" name="minPay" min="0" max="1000000" step="100" defaultValue={minPay || ""} placeholder="Minimum ETB/month" aria-label="Minimum monthly pay in ETB" className="h-10 rounded-lg border border-input bg-background px-3 text-sm"/>
        <Button type="submit" variant="outline">Filter</Button>
        {(searchTerm || statusFilter !== 'ALL' || minPay > 0) ? <Button asChild type="button" variant="ghost"><Link href="/tutor/notifications">Clear filters</Link></Button> : null}
      </form>
      <p className="text-xs text-muted-foreground">{rows.length} matching notification{rows.length === 1 ? '' : 's'}{rows.length === 100 ? ' · latest 100' : ''}</p>
      {rows.length === 0 ? (
        <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">{searchTerm || statusFilter !== 'ALL' || minPay > 0 ? 'No notifications match these filters. Try changing or clearing your filters.' : 'You don\'t have any offer notifications yet.'}</CardContent></Card>
      ) : (
        <ul className="space-y-3">
          {rows.map((item) => (
            <li key={item.id}>
              <Card>
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    {item.type === 'OFFER' && item.offerId ? (
                      <Link href={`/tutor/offers/${item.offerId}`} className="font-medium underline-offset-4 hover:underline">
                        {item.title ?? 'Tutoring offer'}
                      </Link>
                    ) : (
                      <p className="font-medium">{item.title ?? 'Tutoring offer'}</p>
                    )}
                    <p className="text-sm text-muted-foreground">{item.subCity ?? 'Location unavailable'}{item.type === 'PARENT_INTRODUCTION' ? ` · ${item.gradeLevel ?? 'Tutoring'}` : item.salaryAmountEtb != null ? ` · ${Number(item.salaryAmountEtb).toLocaleString('en-ET')} ETB/${item.salaryUnit === 'HOUR' ? 'hour' : 'month'}` : ''} · {new Date(item.createdAt).toLocaleString('en-GB')}</p>
                  </div>
                  <Badge variant={item.type === 'PARENT_INTRODUCTION' ? 'success' : item.status === 'ANSWERED' ? 'success' : item.status === 'QUEUED' ? 'warning' : 'secondary'}>
                    {item.type === 'PARENT_INTRODUCTION' ? 'Profile shared' : item.status === 'ANSWERED' ? 'Responded' : item.status === 'QUEUED' ? 'Waiting' : 'Delivered'}
                  </Badge>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {rows.length === 100 ? <p className="text-center text-xs text-muted-foreground">Showing the latest 100 notifications.</p> : null}
    </main>
  );
}


export default function TutorNotificationsPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; minPay?: string }> }) {
  return (
    <Suspense fallback={<main className="wide p-6 text-sm text-muted-foreground">Loading…</main>}>
      <TutorNotificationsContent searchParams={searchParams} />
    </Suspense>
  );
}
