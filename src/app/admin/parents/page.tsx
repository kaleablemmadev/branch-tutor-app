import { Suspense } from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { connection } from 'next/server';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export default function AdminParentsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <ParentsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ParentsContent({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await connection();
  const session = await getSession();
  if (!session) redirect('/signin?next=/admin/parents');
  const adminId = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);
  if (!adminId || Number(session.telegramId) !== adminId) notFound();

  const { q } = await searchParams;
  const term = String(q ?? '').trim().slice(0, 80);
  const like = `%${term}%`;

  const { rows } = await pool.query<{
    id: string; contactName: string | null; telegramUsername: string | null; telegramId: string | null;
    createdAt: string; requests: number; placed: number;
  }>(
    `SELECT p.id, p."contactName", p."telegramUsername", p."telegramId"::text AS "telegramId", p."createdAt",
            (SELECT count(*)::int FROM "ParentRequest" r WHERE r."parentId" = p.id) AS requests,
            (SELECT count(*)::int FROM "ParentRequest" r JOIN "Assignment" a ON a."requestId" = r.id
              WHERE r."parentId" = p.id AND a.status = 'PLACED') AS placed
     FROM "Parent" p
     WHERE $1 = '' OR p."contactName" ILIKE $2 OR p."telegramUsername" ILIKE $2 OR p."telegramId"::text = $1
     ORDER BY p."createdAt" DESC
     LIMIT 200`,
    [term, like],
  );

  return (
    <main className="mx-auto max-w-5xl space-y-6">
      <header className="space-y-2">
        <Link href="/admin" className="text-sm text-primary underline">← Admin</Link>
        <h1 className="text-3xl font-semibold tracking-tight">Parents</h1>
        <p className="text-sm text-muted-foreground">{rows.length} shown{rows.length === 200 ? ' (first 200)' : ''}. Search by name, username or Telegram ID.</p>
      </header>

      <form method="get" className="flex flex-wrap gap-2">
        <input name="q" defaultValue={term} maxLength={80} placeholder="Name, @username or Telegram ID" className="h-10 min-w-0 flex-1 rounded-lg border bg-background px-3 text-sm" />
        <Button type="submit" size="sm">Search</Button>
      </form>

      <Card>
        <CardContent className="divide-y p-0">
          {rows.length === 0 ? <p className="p-5 text-sm text-muted-foreground">No parents match.</p> : null}
          {rows.map((p) => (
            <div key={p.id} className="grid gap-2 p-4 text-sm sm:grid-cols-[1fr_auto_auto] sm:items-center">
              <div className="min-w-0">
                <p className="font-medium">{p.contactName || 'No name'}</p>
                <p className="text-xs text-muted-foreground">
                  {p.telegramUsername ? `@${p.telegramUsername}` : 'No username'} · ID {p.telegramId ?? '—'} · joined {new Date(p.createdAt).toLocaleDateString('en-GB')}
                </p>
              </div>
              <p className="text-xs text-muted-foreground">{p.requests} request{p.requests === 1 ? '' : 's'}</p>
              <p className="text-xs font-medium">{p.placed} placed</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </main>
  );
}
