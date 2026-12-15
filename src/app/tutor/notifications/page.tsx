import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, Bell } from 'lucide-react';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

type NotificationRow = {
  id: string;
  offerId: string | null;
  title: string | null;
  subCity: string | null;
  status: 'QUEUED' | 'SENT' | 'ANSWERED' | string;
  createdAt: Date;
};

async function TutorNotificationsContent() {
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor/notifications');

  const { rows } = await pool.query<NotificationRow>(
    `SELECT n.id, n.payload->>'offerId' AS "offerId", t.title, t."subCity",
            n.status, n."createdAt"
     FROM "AppNotification" n
     JOIN "TelegramSubscriber" s ON s.id = n."subscriberId"
     LEFT JOIN "TutoringOffer" t ON t.id = n.payload->>'offerId'
     WHERE s."telegramId" = $1 AND n.type = 'OFFER'
     ORDER BY n."createdAt" DESC
     LIMIT 50`,
    [Number(session.telegramId)],
  );

  return (
    <main className="wide space-y-6 pb-16">
      <Link href="/tutor" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to offers
      </Link>
      <header className="space-y-2">
        <h1 className="flex items-center gap-2 text-3xl font-semibold tracking-tight"><Bell className="h-7 w-7 text-primary" /> Notification centre</h1>
        <p className="text-sm text-muted-foreground">Your latest offer notifications, including queued and previously delivered offers.</p>
      </header>

      {rows.length === 0 ? (
        <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">You don&apos;t have any offer notifications yet.</CardContent></Card>
      ) : (
        <ul className="space-y-3">
          {rows.map((item) => (
            <li key={item.id}>
              <Card>
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    {item.offerId ? (
                      <Link href={`/tutor/offers/${item.offerId}`} className="font-medium underline-offset-4 hover:underline">
                        {item.title ?? 'Tutoring offer'}
                      </Link>
                    ) : (
                      <p className="font-medium">Tutoring offer</p>
                    )}
                    <p className="text-sm text-muted-foreground">{item.subCity ?? 'Location unavailable'} · {new Date(item.createdAt).toLocaleString('en-GB')}</p>
                  </div>
                  <Badge variant={item.status === 'ANSWERED' ? 'success' : item.status === 'QUEUED' ? 'warning' : 'secondary'}>
                    {item.status === 'ANSWERED' ? 'Responded' : item.status === 'QUEUED' ? 'Waiting' : 'Delivered'}
                  </Badge>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {rows.length === 50 ? <p className="text-center text-xs text-muted-foreground">Showing the latest 50 notifications.</p> : null}
    </main>
  );
}


export default function TutorNotificationsPage() {
  return (
    <Suspense fallback={<main className="wide p-6 text-sm text-muted-foreground">Loading…</main>}>
      <TutorNotificationsContent />
    </Suspense>
  );
}
