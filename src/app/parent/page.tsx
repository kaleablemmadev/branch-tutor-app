import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { getStrings } from '@/lib/i18n';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Plus, ChevronRight, UserRound, Bell } from 'lucide-react';

type RequestRow = { id: string; childName: string | null; gradeLevel: string; subCity: string; status: string; sessionsPerWeek: number; budgetEtb: number | null; createdAt: Date; agencyName: string | null; assignmentStatus: string | null; agencyResponseCount: number };

async function ParentHome({ searchParams }: { searchParams: Promise<{ closed?: string; q?: string; status?: string }> }) {
  const params = await searchParams;
  const searchTerm = String(params.q ?? '').trim().slice(0, 80);
  const statusFilter = ['OPEN', 'CLOSED'].includes(params.status ?? '') ? params.status! : 'ALL';
  const session = await getSession();
  const { t } = await getStrings();
  if (!session) redirect('/signin?next=/parent');

  const { rows: parent } = await pool.query<{ id: string }>(
    `SELECT id FROM "Parent" WHERE "telegramId" = $1`,
    [Number(session.telegramId)],
  );
  if (!parent[0]) redirect('/register/parent');

  // Counts and request rows are independent once the parent account is resolved.
  const [requestCountsResult, requestsResult] = await Promise.all([
    pool.query<{ total: number; open: number; closed: number }>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE status = 'OPEN')::int AS open,
              count(*) FILTER (WHERE status = 'CLOSED')::int AS closed
       FROM "ParentRequest" WHERE "parentId" = $1`,
      [parent[0].id],
    ),
    pool.query<RequestRow>(
      `SELECT r.id, COALESCE(c.name, r."childName") AS "childName", r."gradeLevel", r."subCity", r.status, r."sessionsPerWeek", r."budgetEtb", r."createdAt",
              (SELECT o.name FROM "Assignment" a JOIN "Organization" o ON o.id = a."organizationId" WHERE a."requestId" = r.id ORDER BY a."sentAt" DESC LIMIT 1) AS "agencyName",
              (SELECT a.status FROM "Assignment" a WHERE a."requestId" = r.id ORDER BY a."sentAt" DESC LIMIT 1) AS "assignmentStatus",
              (SELECT count(*)::int FROM "Assignment" a WHERE a."requestId" = r.id) AS "agencyResponseCount"
       FROM "ParentRequest" r LEFT JOIN "ParentChild" c ON c.id = r."childId" AND c."parentId" = r."parentId" WHERE r."parentId" = $1
         AND ($2 = 'ALL' OR r.status = $2)
         AND ($3 = '' OR COALESCE(c.name, r."childName", '') ILIKE '%' || $3 || '%'
              OR r."gradeLevel" ILIKE '%' || $3 || '%'
              OR r."subCity" ILIKE '%' || $3 || '%'
              OR COALESCE(r."locationDetail", '') ILIKE '%' || $3 || '%'
              OR COALESCE(r."weakSubjects", '') ILIKE '%' || $3 || '%')
       ORDER BY r."createdAt" DESC LIMIT 100`,
      [parent[0].id, statusFilter, searchTerm],
    ),
  ]);
  const requestCounts = requestCountsResult.rows[0];
  const requests = requestsResult.rows;

  return (
    <main className="space-y-6">
      <header className="rise space-y-2">
        <p className="text-sm font-medium text-primary">Parent</p>
        <h1 className="text-3xl font-semibold tracking-tight">{t.parentTitle}</h1>
      </header>
      {params.closed === '1' ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Your request has been closed.</p> : null}
      <section className="grid grid-cols-3 gap-2">
        <Link href="/parent" className="rounded-xl border p-3 transition hover:border-primary/50"><p className="text-xs text-muted-foreground">All requests</p><p className="mt-1 text-2xl font-semibold tabular-nums">{requestCounts.total}</p></Link>
        <Link href="/parent?status=OPEN" className="rounded-xl border p-3 transition hover:border-primary/50"><p className="text-xs text-muted-foreground">Open</p><p className="mt-1 text-2xl font-semibold tabular-nums">{requestCounts.open}</p></Link>
        <Link href="/parent?status=CLOSED" className="rounded-xl border p-3 transition hover:border-primary/50"><p className="text-xs text-muted-foreground">Closed</p><p className="mt-1 text-2xl font-semibold tabular-nums">{requestCounts.closed}</p></Link>
      </section>
      <Button asChild size="lg" className="w-full"><Link href="/register/parent"><Plus className="h-4 w-4" /> New request</Link></Button>
      <div className="flex flex-wrap gap-4"><Link href="/parent/children" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><UserRound className="h-4 w-4"/> Manage children</Link><Link href="/parent/notifications" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><Bell className="h-4 w-4"/> Updates</Link><Link href="/parent/settings" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><UserRound className="h-4 w-4"/> Profile, contact details and help</Link></div>
      <p className="text-xs text-muted-foreground">Each request belongs to a child profile. You can create separate profiles for siblings and keep their requests together.</p>
      <form method="get" className="grid gap-2 rounded-xl border p-3 sm:grid-cols-[1fr_170px_auto]">
        <input name="q" defaultValue={searchTerm} maxLength={80} placeholder="Search child, grade, area, subject…" className="h-10 min-w-0 rounded-lg border border-input bg-background px-3 text-sm"/>
        <select name="status" defaultValue={statusFilter} className="h-10 rounded-lg border border-input bg-background px-3 text-sm"><option value="ALL">All statuses</option><option value="OPEN">Open</option><option value="CLOSED">Closed</option></select>
        <Button type="submit" variant="outline">Filter requests</Button>
      </form>
      <p className="text-xs text-muted-foreground">{requests.length} matching request{requests.length === 1 ? '' : 's'}{searchTerm || statusFilter !== 'ALL' ? ' · filtered results' : ' · latest 100 shown'}</p>
      {requests.length === 0 ? <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">{searchTerm || statusFilter !== 'ALL' ? 'No requests match these filters. Try a different search or status.' : 'No requests yet.'}</p> : null}
      <ul className="space-y-3">
        {requests.map((r) => (
          <li key={r.id}>
            <Link href={`/parent/${r.id}`} className="block">
              <Card className="flex items-center justify-between gap-3 p-4 transition-colors hover:border-primary/50">
                <div className="min-w-0 space-y-1">
                  <p className="font-medium">{r.childName ? r.childName + " · " : ""}{r.gradeLevel} · {r.subCity}</p>
                  <p className="text-xs text-muted-foreground">{r.sessionsPerWeek}/week · {r.budgetEtb === null ? 'Budget not set' : `${r.budgetEtb.toLocaleString()} ETB`} · {new Date(r.createdAt).toLocaleDateString('en-GB')}</p>
                  {r.agencyName ? <p className="text-xs text-muted-foreground">{r.agencyName}: {(r.assignmentStatus ?? 'SENT').toLowerCase()}{r.agencyResponseCount > 1 ? ` · ${r.agencyResponseCount} agencies contacted` : ''}</p> : <p className="text-xs text-muted-foreground">Waiting for an agency</p>}
                </div>
                <div className="flex shrink-0 items-center gap-2"><Badge variant={r.status === 'OPEN' ? 'success' : 'secondary'}>{r.status.toLowerCase()}</Badge><ChevronRight className="h-4 w-4 text-muted-foreground"/></div>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}

export default function ParentPage({ searchParams }: { searchParams: Promise<{ closed?: string; q?: string; status?: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <ParentHome searchParams={searchParams} />
    </Suspense>
  );
}
