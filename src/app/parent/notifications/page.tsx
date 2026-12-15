import { connection } from 'next/server';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Bell, CheckCheck } from 'lucide-react';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { markAllParentNotificationsRead, markParentNotificationRead } from './actions';

type NotificationRow = { id: string; category: string; title: string; message: string; href: string; createdAt: Date; readAt: Date | null };

async function ParentNotificationsContent() {
  await connection();
  const session = await getSession();
  if (!session) redirect('/signin?next=/parent/notifications');
  const { rows: parents } = await pool.query<{ id: string }>(
    `SELECT id FROM "Parent" WHERE "telegramId" = $1`, [Number(session.telegramId)],
  );
  if (!parents[0]) redirect('/register/parent');
  const { rows } = await pool.query<NotificationRow>(
    `SELECT id, category, title, message, href, "createdAt", "readAt"
     FROM "ParentNotification" WHERE "parentId" = $1
     ORDER BY "createdAt" DESC LIMIT 100`, [parents[0].id],
  );
  const unread = rows.filter((item) => !item.readAt).length;
  return <main className="space-y-5">
    <Link href="/parent" className="inline-flex items-center gap-2 text-sm text-muted-foreground"><ArrowLeft className="h-4 w-4"/> Parent workspace</Link>
    <header className="flex items-center justify-between gap-3"><div><p className="text-sm font-medium text-primary">Parent workspace</p><h1 className="text-3xl font-semibold tracking-tight">Updates</h1><p className="text-sm text-muted-foreground">{unread} unread updates</p></div><Bell className="h-7 w-7 text-primary"/></header>
    {unread > 0 ? <form action={markAllParentNotificationsRead}><Button type="submit" variant="outline" size="sm"><CheckCheck className="h-4 w-4"/> Mark all read</Button></form> : null}
    {rows.length === 0 ? <Card><CardContent className="p-8 text-center"><Bell className="mx-auto mb-3 h-8 w-8 text-muted-foreground"/><p className="font-medium">No updates yet</p><p className="mt-1 text-sm text-muted-foreground">Agency responses and tutor introductions will appear here.</p></CardContent></Card> : <ul className="space-y-3">{rows.map((item) => <li key={item.id}><Card className={item.readAt ? 'opacity-80' : 'border-primary/40'}><CardContent className="space-y-3 p-4">
      <div className="flex items-start justify-between gap-3"><div><p className="font-medium">{item.title}</p><p className="mt-1 text-sm text-muted-foreground">{item.message}</p></div>{!item.readAt ? <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Unread"/> : null}</div>
      <div className="flex items-center justify-between gap-3"><span className="text-xs text-muted-foreground">{new Date(item.createdAt).toLocaleString('en-GB')}</span><div className="flex items-center gap-3"><Link href={item.href} className="text-sm font-medium text-primary">View request</Link>{!item.readAt ? <form action={markParentNotificationRead}><input type="hidden" name="notificationId" value={item.id}/><Button type="submit" size="sm" variant="ghost">Mark read</Button></form> : null}</div></div>
    </CardContent></Card></li>)}</ul>}
  </main>;
}

export default function ParentNotificationsPage() {
  return <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading updates…</p>}><ParentNotificationsContent/></Suspense>;
}
