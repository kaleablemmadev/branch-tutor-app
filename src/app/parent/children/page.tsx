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

async function ChildrenContent({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  await connection();
  const params = await searchParams;
  const session = await getSession();
  if (!session) redirect('/signin?next=/parent/children');
  const { rows: parents } = await pool.query<{ id: string }>(
    `SELECT id FROM "Parent" WHERE "telegramId" = $1`,
    [Number(session.telegramId)],
  );
  if (!parents[0]) redirect('/register/parent');
  const { rows: children } = await pool.query<{ id: string; name: string; createdAt: Date; requestCount: number }>(
    `SELECT c.id, c.name, c."createdAt", count(r.id)::int AS "requestCount"
     FROM "ParentChild" c
     LEFT JOIN "ParentRequest" r ON r."childId" = c.id AND r."parentId" = c."parentId"
     WHERE c."parentId" = $1
     GROUP BY c.id
     ORDER BY c."createdAt" ASC`,
    [parents[0].id],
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
      <section className="space-y-3">
        <h2 className="font-semibold">Your children ({children.length})</h2>
        {children.length === 0 ? <p className="text-sm text-muted-foreground">No child profiles yet. Add one above or create one when submitting your first request.</p> : null}
        {children.map((child) => <Card key={child.id}><CardContent className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><Baby className="h-5 w-5 shrink-0 text-primary"/><div className="min-w-0"><p className="font-medium">{child.name}</p><p className="text-xs text-muted-foreground">{child.requestCount} {child.requestCount === 1 ? 'request' : 'requests'}</p></div></div></div>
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
