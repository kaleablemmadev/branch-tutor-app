import { connection } from 'next/server';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Baby, Plus, PencilLine } from 'lucide-react';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { createParentChild, renameParentChild } from './actions';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

async function ChildrenContent({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string; q?: string }> }) {
  await connection();
  const params = await searchParams;
  const searchTerm = String(params.q ?? '').trim().slice(0, 60);
  const session = await getSession();
  if (!session) redirect('/signin?next=/parent/children');
  const { rows: parents } = await pool.query<{ id: string }>(
    `SELECT id FROM "Parent" WHERE "telegramId" = $1`,
    [Number(session.telegramId)],
  );
  if (!parents[0]) redirect('/register/parent');
  const { rows: children } = await pool.query<{ id: string; name: string; createdAt: Date; requestCount: number; latestRequestId: string | null; latestRequestGrade: string | null; latestRequestArea: string | null; latestRequestStatus: string | null; latestRequestAt: Date | null }>(
    `SELECT c.id, c.name, c."createdAt", count(r.id)::int AS "requestCount",
            latest.id AS "latestRequestId", latest."gradeLevel" AS "latestRequestGrade",
            latest."subCity" AS "latestRequestArea", latest.status AS "latestRequestStatus",
            latest."createdAt" AS "latestRequestAt"
     FROM "ParentChild" c
     LEFT JOIN "ParentRequest" r ON r."childId" = c.id AND r."parentId" = c."parentId"
     LEFT JOIN LATERAL (
       SELECT pr.id, pr."gradeLevel", pr."subCity", pr.status, pr."createdAt"
       FROM "ParentRequest" pr
       WHERE pr."childId" = c.id AND pr."parentId" = c."parentId"
       ORDER BY pr."createdAt" DESC LIMIT 1
     ) latest ON true
     WHERE c."parentId" = $1 AND ($2 = '' OR c.name ILIKE '%' || $2 || '%')
     GROUP BY c.id, latest.id, latest."gradeLevel", latest."subCity", latest.status, latest."createdAt"
     ORDER BY c."createdAt" ASC`,
    [parents[0].id, searchTerm],
  );

  return (
    <main className="space-y-6">
      <Link href="/parent" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4"/> Parent workspace</Link>
      <header className="space-y-2">
        <p className="text-sm font-medium text-primary">Family profiles</p>
        <h1 className="text-3xl font-semibold tracking-tight">Manage children</h1>
        <p className="text-sm text-muted-foreground">Keep each child&apos;s tutoring requests and history grouped under their own private profile.</p>
      </header>
      {params.saved === '1' ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Child profile saved.</p> : null}
      {params.error === 'name' ? <p role="alert" className="rounded-xl border border-rose-200 p-3 text-sm">Enter a name of up to 60 characters.</p> : null}
      {params.error === 'missing' ? <p role="alert" className="rounded-xl border border-rose-200 p-3 text-sm">That child profile could not be found.</p> : null}
      <Card><CardContent className="space-y-4 p-5">
        <div className="flex items-center gap-2"><Plus className="h-5 w-5 text-primary"/><h2 className="font-semibold">Add a child</h2></div>
        <form action={createParentChild} className="flex flex-col gap-3 sm:flex-row">
          <div className="min-w-0 flex-1 space-y-2"><Label htmlFor="new-child-name">Name or private nickname</Label><Input id="new-child-name" name="name" required maxLength={60} placeholder="e.g. Sami"/></div>
          <Button type="submit" className="sm:mt-7"><Plus className="h-4 w-4"/> Add child</Button>
        </form>
      </CardContent></Card>
      <form method="get" className="flex flex-col gap-2 sm:flex-row">
        <Input type="search" name="q" defaultValue={searchTerm} maxLength={60} placeholder="Find a child by name…" aria-label="Search child profiles" className="min-w-0 flex-1"/>
        <Button type="submit" variant="outline">Search</Button>
        {searchTerm ? <Button asChild type="button" variant="ghost"><Link href="/parent/children">Clear</Link></Button> : null}
      </form>
      <section className="space-y-3">
        <h2 className="font-semibold">Your children ({children.length}{searchTerm ? ' found' : ''})</h2>
        {children.length === 0 ? <p className="text-sm text-muted-foreground">{searchTerm ? 'No child profiles match that name.' : 'No child profiles yet. Add one above or create one when submitting your first request.'}</p> : null}
        {children.map((child) => <Card key={child.id}><CardContent className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><Baby className="h-5 w-5 shrink-0 text-primary"/><div className="min-w-0"><p className="font-medium">{child.name}</p><p className="text-xs text-muted-foreground">{child.requestCount} {child.requestCount === 1 ? 'request' : 'requests'}</p></div></div></div>
          {child.latestRequestId ? <div className="rounded-lg bg-muted/50 p-3">
            <p className="text-xs font-medium text-muted-foreground">Most recent request</p>
            <Link href={`/parent/${child.latestRequestId}`} className="mt-1 block text-sm font-medium underline-offset-4 hover:underline">
              {child.latestRequestGrade} · {child.latestRequestArea}
            </Link>
            <p className="mt-1 text-xs text-muted-foreground">{child.latestRequestStatus?.toLowerCase()} · {child.latestRequestAt ? new Date(child.latestRequestAt).toLocaleDateString('en-GB') : ''}</p>
          </div> : <p className="text-xs text-muted-foreground">No tutoring requests yet.</p>}
          <form action={renameParentChild} className="flex flex-col gap-2 sm:flex-row">
            <input type="hidden" name="childId" value={child.id}/>
            <Input name="name" required maxLength={60} defaultValue={child.name} aria-label={`Rename ${child.name}`}/>
            <Button type="submit" variant="outline"><PencilLine className="h-4 w-4"/> Rename</Button>
          </form>
        </CardContent></Card>)}
      </section>
      <p className="text-xs text-muted-foreground">Profiles with request history cannot be deleted, so previous agency responses and placements remain connected to the right child.</p>
    </main>
  );
}

export default function ParentChildrenPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  return <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading children…</p>}><ChildrenContent searchParams={searchParams}/></Suspense>;
}
