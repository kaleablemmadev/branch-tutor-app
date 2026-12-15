import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Plus, ChevronRight, UserRound } from 'lucide-react';

type ChildRow = { id: string; name: string; requestCount: number };

type RequestRow = { id: string; childLabel: string | null; gradeLevel: string; subCity: string; status: string; sessionsPerWeek: number; budgetEtb: number | null; createdAt: Date; agencyName: string | null; assignmentStatus: string | null };

async function ParentHome({ searchParams }: { searchParams: Promise<{ closed?: string }> }) {
  const params = await searchParams;
  const session = await getSession();
  if (!session) redirect('/signin?next=/parent');

  const { rows: parent } = await pool.query<{ id: string }>(
    `SELECT id FROM "Parent" WHERE "telegramId" = $1`,
    [Number(session.telegramId)],
  );
  if (!parent[0]) redirect('/register/parent');

  const { rows: children } = await pool.query<ChildRow>(
    `SELECT c.id, c.name, count(r.id)::int AS "requestCount"
     FROM "ParentChild" c LEFT JOIN "ParentRequest" r ON r."childId" = c.id
     WHERE c."parentId" = $1 GROUP BY c.id ORDER BY c."createdAt" ASC`,
    [parent[0].id],
  );

  const { rows: requests } = await pool.query<RequestRow>(
    `SELECT r.id, COALESCE(c.name, r."childName") AS "childLabel", r."gradeLevel", r."subCity", r.status, r."sessionsPerWeek", r."budgetEtb", r."createdAt",
            (SELECT o.name FROM "Assignment" a JOIN "Organization" o ON o.id = a."organizationId" WHERE a."requestId" = r.id ORDER BY a."sentAt" DESC LIMIT 1) AS "agencyName",
            (SELECT a.status FROM "Assignment" a WHERE a."requestId" = r.id ORDER BY a."sentAt" DESC LIMIT 1) AS "assignmentStatus"
     FROM "ParentRequest" r LEFT JOIN "ParentChild" c ON c.id = r."childId" WHERE r."parentId" = $1 ORDER BY r."createdAt" DESC LIMIT 50`,
    [parent[0].id],
  );

  return (
    <main className="space-y-6">
      <header className="rise space-y-2">
        <p className="text-sm font-medium text-primary">Parent</p>
        <h1 className="text-3xl font-semibold tracking-tight">Your requests</h1>
      </header>
      {params.closed === '1' ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Your request has been closed.</p> : null}
      <Button asChild size="lg" className="w-full"><Link href="/register/parent"><Plus className="h-4 w-4" /> New request</Link></Button>
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3"><div><h2 className="font-semibold">Children</h2><p className="text-xs text-muted-foreground">Keep each child's requests together.</p></div><Link href="/parent/children" className="text-sm font-medium text-primary">Manage</Link></div>
        {children.length ? <div className="grid gap-2 sm:grid-cols-2">{children.map((child) => <Card key={child.id} className="p-3"><p className="font-medium">{child.name}</p><p className="text-xs text-muted-foreground">{child.requestCount} {child.requestCount === 1 ? 'request' : 'requests'}</p></Card>)}</div> : <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">No child profiles yet. Add one when creating your first request.</p>}
      </section>
      <Link href="/parent/settings" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><UserRound className="h-4 w-4"/> Profile, contact details and help</Link>
      <p className="text-xs text-muted-foreground">Each request belongs to one child and grade. Sibling requests stay grouped under their own child profiles.</p>
      {requests.length === 0 ? <p className="text-sm text-muted-foreground">No requests yet.</p> : null}
      <ul className="space-y-3">
        {requests.map((r) => (
          <li key={r.id}>
            <Link href={`/parent/${r.id}`} className="block">
              <Card className="flex items-center justify-between gap-3 p-4 transition-colors hover:border-primary/50">
                <div className="min-w-0 space-y-1">
                  <p className="font-medium">{r.childLabel ? r.childLabel + " · " : ""}{r.gradeLevel} · {r.subCity}</p>
                  <p className="text-xs text-muted-foreground">{r.sessionsPerWeek}/week · {r.budgetEtb === null ? 'Budget not set' : `${r.budgetEtb.toLocaleString()} ETB`} · {new Date(r.createdAt).toLocaleDateString('en-GB')}</p>
                  {r.agencyName ? <p className="text-xs text-muted-foreground">{r.agencyName}: {(r.assignmentStatus ?? 'SENT').toLowerCase()}</p> : <p className="text-xs text-muted-foreground">Waiting for an agency</p>}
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

export default function ParentPage({ searchParams }: { searchParams: Promise<{ closed?: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <ParentHome searchParams={searchParams} />
    </Suspense>
  );
}
