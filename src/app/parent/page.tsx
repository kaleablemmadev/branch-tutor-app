import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Plus } from 'lucide-react';

type RequestRow = { id: string; gradeLevel: string; subCity: string; status: string; sessionsPerWeek: number; budgetEtb: number; createdAt: Date };

async function ParentHome() {
  const session = await getSession();
  if (!session) redirect('/signin?next=/parent');

  const { rows: parent } = await pool.query<{ id: string }>(
    `SELECT id FROM "Parent" WHERE "telegramId" = $1`,
    [Number(session.telegramId)],
  );
  if (!parent[0]) redirect('/register/parent');

  const { rows: requests } = await pool.query<RequestRow>(
    `SELECT id, "gradeLevel", "subCity", status, "sessionsPerWeek", "budgetEtb", "createdAt"
     FROM "ParentRequest" WHERE "parentId" = $1 ORDER BY "createdAt" DESC LIMIT 50`,
    [parent[0].id],
  );

  return (
    <main className="space-y-6">
      <header className="rise space-y-2">
        <p className="text-sm font-medium text-primary">Parent</p>
        <h1 className="text-3xl font-semibold tracking-tight">Your requests</h1>
      </header>
      <Button asChild size="lg" className="w-full"><Link href="/register/parent"><Plus className="h-4 w-4" /> New request</Link></Button>
      {requests.length === 0 ? <p className="text-sm text-muted-foreground">No requests yet.</p> : null}
      <ul className="space-y-3">
        {requests.map((r) => (
          <li key={r.id}>
            <Card className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-medium">{r.gradeLevel} · {r.subCity}</p>
                <p className="text-xs text-muted-foreground">{r.sessionsPerWeek}/week · {r.budgetEtb.toLocaleString()} ETB · {new Date(r.createdAt).toLocaleDateString('en-GB')}</p>
              </div>
              <Badge variant={r.status === 'OPEN' ? 'success' : 'secondary'}>{r.status.toLowerCase()}</Badge>
            </Card>
          </li>
        ))}
      </ul>
    </main>
  );
}

export default function ParentPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <ParentHome />
    </Suspense>
  );
}
