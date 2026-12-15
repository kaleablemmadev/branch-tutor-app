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

async function ParentNotificationsContent({ searchParams }: { searchParams: Promise<{ category?: string; read?: string; q?: string }> }) {
  await connection();
  const params = await searchParams;
  const categories = ['REQUEST_UPDATES', 'TUTOR_INTRODUCTIONS', 'PLACEMENT_UPDATES'];
  const categoryFilter = categories.includes(params.category ?? '') ? params.category! : 'ALL';
  const readFilter = ['UNREAD', 'READ'].includes(params.read ?? '') ? params.read! : 'ALL';
  const searchTerm = String(params.q ?? '').trim().slice(0, 80);
  const session = await getSession();
  if (!session) redirect('/signin?next=/parent/notifications');
  const { rows: parents } = await pool.query<{ id: string }>(
    `SELECT id FROM "Parent" WHERE "telegramId" = $1`, [Number(session.telegramId)],
  );
  if (!parents[0]) redirect('/register/parent');
  const { rows } = await pool.query<NotificationRow>(
    `SELECT id, category, title, message, href, "createdAt", "readAt"
     FROM "ParentNotification" WHERE "parentId" = $1
       AND ($2 = 'ALL' OR category = $2)
       AND ($3 = 'ALL' OR ($3 = 'UNREAD' AND "readAt" IS NULL) OR ($3 = 'READ' AND "readAt" IS NOT NULL))
       AND ($4 = '' OR title ILIKE '%' || $4 || '%' OR message ILIKE '%' || $4 || '%')
     ORDER BY "createdAt" DESC LIMIT 100`, [parents[0].id, categoryFilter, readFilter, searchTerm],
  );
  const { rows: unreadRows } = await pool.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM "ParentNotification" WHERE "parentId" = $1 AND "readAt" IS NULL`,
    [parents[0].id],
  );
  const unread = unreadRows[0]?.count ?? 0;
  return <main className="space-y-5">
    <Link href="/parent" className="inline-flex items-center gap-2 text-sm text-muted-foreground"><ArrowLeft className="h-4 w-4"/> Parent workspace</Link>
    <header className="flex items-center justify-between gap-3"><div><p className="text-sm font-medium text-primary">Parent workspace</p><h1 className="text-3xl font-semibold tracking-tight">Updates</h1><p className="text-sm text-muted-foreground">{unread} unread updates</p></div><Bell className="h-7 w-7 text-primary"/></header>
    <form method="get" className="grid gap-2 rounded-xl border p-3 sm:grid-cols-[1fr_1fr_160px_auto]">
      <input type="search" name="q" defaultValue={searchTerm} maxLength={80} placeholder="Search updates…" aria-label="Search notification title or message" className="h-10 min-w-0 rounded-lg border border-input bg-background px-3 text-sm"/>
      <select name="category" defaultValue={categoryFilter} className="h-10 rounded-lg border border-input bg-background px-3 text-sm"><option value="ALL">All update types</option><option value="REQUEST_UPDATES">Request updates</option><option value="TUTOR_INTRODUCTIONS">Tutor introductions</option><option value="PLACEMENT_UPDATES">Placement updates</option></select>
      <select name="read" defaultValue={readFilter} className="h-10 rounded-lg border border-input bg-background px-3 text-sm"><option value="ALL">Read and unread</option><option value="UNREAD">Unread only</option><option value="READ">Read only</option></select>
      <Button type="submit" variant="outline">Filter updates</Button>
      {(searchTerm || categoryFilter !== 'ALL' || readFilter !== 'ALL') ? <Button asChild type="button" variant="ghost"><Link href="/parent/notifications">Clear filters</Link></Button> : null}
    </form>
    <p className="text-xs text-muted-foreground">{rows.length} matching update{rows.length === 1 ? '' : 's'}{rows.length === 100 ? ' · latest 100' : ''}{categoryFilter !== 'ALL' || readFilter !== 'ALL' ? ' · filtered results' : ''}</p>
    {unread > 0 ? <form action={markAllParentNotificationsRead}><Button type="submit" variant="outline" size="sm"><CheckCheck className="h-4 w-4"/> Mark all read</Button></form> : null}
    {rows.length === 0 ? <Card><CardContent className="p-8 text-center"><Bell className="mx-auto mb-3 h-8 w-8 text-muted-foreground"/><p className="font-medium">{searchTerm || categoryFilter !== 'ALL' || readFilter !== 'ALL' ? 'No updates match these filters' : 'No updates yet'}</p><p className="mt-1 text-sm text-muted-foreground">Agency responses and tutor introductions will appear here.</p></CardContent></Card> : <ul className="space-y-3">{rows.map((item) => <li key={item.id}><Card className={item.readAt ? 'opacity-80' : 'border-primary/40'}><CardContent className="space-y-3 p-4">
      <div className="flex items-start justify-between gap-3"><div><p className="font-medium">{item.title}</p><p className="mt-1 text-sm text-muted-foreground">{item.message}</p></div>{!item.readAt ? <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Unread"/> : null}</div>
      <div className="flex items-center justify-between gap-3"><span className="text-xs text-muted-foreground">{new Date(item.createdAt).toLocaleString('en-GB')}</span><div className="flex items-center gap-3"><Link href={item.href} className="text-sm font-medium text-primary">View request</Link>{!item.readAt ? <form action={markParentNotificationRead}><input type="hidden" name="notificationId" value={item.id}/><Button type="submit" size="sm" variant="ghost">Mark read</Button></form> : null}</div></div>
    </CardContent></Card></li>)}</ul>}
  </main>;
}

export default function ParentNotificationsPage({ searchParams }: { searchParams: Promise<{ category?: string; read?: string; q?: string }> }) {
  return <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading updates…</p>}><ParentNotificationsContent searchParams={searchParams}/></Suspense>;
}
