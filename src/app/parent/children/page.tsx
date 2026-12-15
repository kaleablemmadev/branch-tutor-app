import { connection } from 'next/server';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Baby, Pencil, Trash2 } from 'lucide-react';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { createChildProfile, renameChildProfile, deleteUnusedChildProfile } from './actions';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type ChildRow = { id: string; name: string; requestCount: number; createdAt: Date };

async function ChildProfilesContent({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  await connection();
  const params = await searchParams;
  const session = await getSession();
  if (!session) redirect('/signin?next=/parent/children');
  const { rows: parent } = await pool.query<{ id: string }>(
    `SELECT id FROM "Parent" WHERE "telegramId" = $1`,
    [Number(session.telegramId)],
  );
  if (!parent[0]) redirect('/register/parent');
  const { rows: children } = await pool.query<ChildRow>(
    `SELECT c.id, c.name, c."createdAt", count(r.id)::int AS "requestCount"
     FROM "ParentChild" c LEFT JOIN "ParentRequest" r ON r."childId" = c.id
     WHERE c."parentId" = $1 GROUP BY c.id ORDER BY c."createdAt" ASC`,
    [parent[0].id],
  );

  return <main className="space-y-6">
    <Link href="/parent" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4"/> Parent workspace</Link>
    <header className="space-y-2"><p className="text-sm font-medium text-primary">Parent workspace</p><h1 className="text-3xl font-semibold tracking-tight">Children</h1><p className="text-sm text-muted-foreground">Manage private profiles so each child's tutoring requests and history stay together.</p></header>
    {params.saved === '1' ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Child profile updated.</p> : null}
    {params.error === 'name' ? <p role="alert" className="rounded-xl border border-rose-200 p-3 text-sm">Enter a name or nickname up to 60 characters.</p> : null}
    {params.error === 'in_use' ? <p role="alert" className="rounded-xl border border-amber-200 p-3 text-sm">This profile has request history and cannot be deleted.</p> : null}
    {params.error === 'not_found' ? <p role="alert" className="rounded-xl border border-amber-200 p-3 text-sm">That child profile could not be found.</p> : null}
    <Card><CardContent className="space-y-4 p-5">
      <div className="flex items-center gap-2"><Baby className="h-5 w-5 text-primary"/><h2 className="font-semibold">Add a child</h2></div>
      <form action={createChildProfile} className="flex flex-col gap-3 sm:flex-row"><div className="min-w-0 flex-1 space-y-2"><Label htmlFor="new-child-name">Name or private nickname</Label><Input id="new-child-name" name="name" required maxLength={60} placeholder="e.g. Sami"/></div><Button type="submit" className="sm:mt-7">Add profile</Button></form>
    </CardContent></Card>
    <section className="space-y-3"><h2 className="font-semibold">Your child profiles</h2>
      {children.length === 0 ? <p className="text-sm text-muted-foreground">No profiles yet. Add one above or create one while submitting a request.</p> : children.map((child) => <Card key={child.id}><CardContent className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-3"><div><p className="font-medium">{child.name}</p><p className="text-xs text-muted-foreground">{child.requestCount} {child.requestCount === 1 ? 'request' : 'requests'}</p></div>{child.requestCount === 0 ? <form action={deleteUnusedChildProfile}><input type="hidden" name="childId" value={child.id}/><Button type="submit" variant="ghost" size="icon" aria-label={`Delete ${child.name}`}><Trash2 className="h-4 w-4"/></Button></form> : null}</div>
        <form action={renameChildProfile} className="flex flex-col gap-2 sm:flex-row"><input type="hidden" name="childId" value={child.id}/><Input name="name" required maxLength={60} defaultValue={child.name} aria-label={`Rename ${child.name}`}/><Button type="submit" variant="outline"><Pencil className="h-4 w-4"/> Rename</Button></form>
      </CardContent></Card>)}
    </section>
  </main>;
}

export default function ParentChildrenPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  return <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading children…</p>}><ChildProfilesContent searchParams={searchParams}/></Suspense>;
}
