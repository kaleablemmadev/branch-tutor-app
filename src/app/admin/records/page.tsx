import { Suspense } from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { connection } from 'next/server';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { resumePausedOffer, closePausedOffer } from './actions';

// Read-only admin lists. Paused offers are open offers whose channel posts keep failing, as in the bot.
const MAX_POST_FAILURES = 5; // Must match the bot's reposts.ts
const VIEWS = ['paused', 'feedback', 'audit'] as const;
type View = (typeof VIEWS)[number];

export default function AdminRecordsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <RecordsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function RecordsContent({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  await connection();
  const session = await getSession();
  if (!session) redirect('/signin?next=/admin/records');
  const adminId = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);
  if (!adminId || Number(session.telegramId) !== adminId) notFound();

  const { view: rawView } = await searchParams;
  const view: View = (VIEWS as readonly string[]).includes(rawView ?? '') ? (rawView as View) : 'paused';

  let rows: Record<string, string | number | null>[] = [];
  if (view === 'paused') {
    rows = (await pool.query(
      `SELECT t.id, t.title, t."subCity", o.name AS business, t."postedAt", t."postFailures"
       FROM "TutoringOffer" t JOIN "Organization" o ON o.id = t."organizationId"
       WHERE t.status = 'OPEN' AND t."postFailures" >= $1 ORDER BY t."postedAt" DESC LIMIT 200`,
      [MAX_POST_FAILURES],
    )).rows;
  } else if (view === 'feedback') {
    rows = (await pool.query(
      `SELECT role, category, "fromUsername", message, "createdAt" FROM "Feedback"
       ORDER BY "createdAt" DESC LIMIT 200`,
    )).rows;
  } else {
    rows = (await pool.query(
      `SELECT action, "actorType", "entityType", metadata::text AS metadata, "createdAt" FROM "AuditEvent"
       ORDER BY "createdAt" DESC LIMIT 200`,
    )).rows;
  }

  const tabs: { id: View; label: string }[] = [
    { id: 'paused', label: 'Paused offers' },
    { id: 'feedback', label: 'Feedback' },
    { id: 'audit', label: 'Audit log' },
  ];

  return (
    <main className="mx-auto max-w-5xl space-y-6">
      <header className="space-y-2">
        <Link href="/admin" className="text-sm text-primary underline">← Admin</Link>
        <h1 className="text-3xl font-semibold tracking-tight">Records</h1>
        <nav className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <Link key={t.id} href={`/admin/records?view=${t.id}`} className={view === t.id ? 'rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground' : 'rounded-full border px-4 py-2 text-sm font-medium hover:bg-muted'}>{t.label}</Link>
          ))}
        </nav>
      </header>

      <Card>
        <CardContent className="divide-y p-0">
          {rows.length === 0 ? <p className="p-5 text-sm text-muted-foreground">Nothing here yet.</p> : null}
          {rows.map((r, i) => (
            <div key={i} className="space-y-1 p-4 text-sm">
              {view === 'paused' ? (
                <>
                  <p className="font-medium">{String(r.title)}</p>
                  <p className="text-xs text-muted-foreground">{String(r.business)} · {String(r.subCity)} · posted {new Date(String(r.postedAt)).toLocaleDateString('en-GB')} · {String(r.postFailures)} failed posts</p>
                  <div className="mt-2 flex gap-2">
                    <form action={resumePausedOffer}><input type="hidden" name="id" value={String(r.id)} /><Button type="submit" size="sm" variant="outline">Retry posting</Button></form>
                    <form action={closePausedOffer}><input type="hidden" name="id" value={String(r.id)} /><Button type="submit" size="sm" variant="outline">Close offer</Button></form>
                  </div>
                </>
              ) : null}
              {view === 'feedback' ? (
                <>
                  <p className="font-medium">{String(r.role)} · {String(r.category ?? 'General')}</p>
                  <p className="text-xs text-muted-foreground">{r.fromUsername ? `@${String(r.fromUsername)}` : 'Anonymous'} · {new Date(String(r.createdAt)).toLocaleString('en-GB')}</p>
                  <p className="whitespace-pre-wrap">{String(r.message)}</p>
                </>
              ) : null}
              {view === 'audit' ? (
                <>
                  <p className="font-medium">{String(r.action)}</p>
                  <p className="text-xs text-muted-foreground">{String(r.actorType)} · {String(r.entityType)} · {new Date(String(r.createdAt)).toLocaleString('en-GB')}</p>
                  {r.metadata && r.metadata !== '{}' ? <p className="break-all font-mono text-xs">{String(r.metadata)}</p> : null}
                </>
              ) : null}
            </div>
          ))}
        </CardContent>
      </Card>
    </main>
  );
}
