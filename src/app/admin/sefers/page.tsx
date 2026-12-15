import { Suspense } from 'react';
import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { generateInitialSefers, decideSeferSuggestion } from './actions';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Suggestion = { id: string; subCity: string; proposedName: string; info: string | null; source: string; aiReason: string | null; matchedName: string | null; matchedSeferId: string | null; createdAt: Date };

async function SefersContent() {
  await connection();
  const session = await getSession();
  const adminId = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);
  if (!session || !adminId || Number(session.telegramId) !== adminId) notFound();

  const { rows } = await pool.query<Suggestion>(
    `SELECT s.id, s."subCity", s."proposedName", s.info, s.source, s."aiReason", m.name AS "matchedName", s."matchedSeferId", s."createdAt"
     FROM "SeferSuggestion" s
     LEFT JOIN "Sefer" m ON m.id = s."matchedSeferId"
     WHERE s.status = 'PENDING'
     ORDER BY s."createdAt" DESC
     LIMIT 200`,
  );

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <h1 className="text-2xl font-semibold">Sefer review</h1>
      <Card><CardContent className="space-y-3 p-5">
        <h2 className="font-semibold">Draft starting sefers with AI</h2>
        <p className="text-sm text-muted-foreground">Creates up to 10 suggestions for one sub-city. Nothing goes live until you approve it below.</p>
        <form action={generateInitialSefers} className="flex gap-2">
          <Input name="subCity" placeholder="Sub-city, e.g. Bole" required maxLength={60} aria-label="Sub-city"/>
          <Button type="submit">Draft</Button>
        </form>
      </CardContent></Card>

      <section className="space-y-3">
        <h2 className="font-semibold">Waiting for your decision ({rows.length})</h2>
        {rows.length === 0 ? <p className="text-sm text-muted-foreground">Nothing waiting.</p> : null}
        {rows.map((s) => (
          <Card key={s.id}><CardContent className="space-y-3 p-4">
            <div>
              <p className="font-medium">{s.proposedName} <span className="text-xs text-muted-foreground">· {s.subCity} · {s.source === 'AI_INITIAL' ? 'AI draft' : 'Tutor proposal'}</span></p>
              {s.info ? <p className="text-sm text-muted-foreground">{s.info}</p> : null}
              <p className="mt-1 text-xs">
                {s.matchedSeferId ? <>AI thinks this is <strong>{s.matchedName}</strong>. </> : <>AI says it is new. </>}
                <span className="text-muted-foreground">{s.aiReason}</span>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <form action={decideSeferSuggestion}><input type="hidden" name="id" value={s.id}/><input type="hidden" name="action" value="create"/><Button type="submit" size="sm">Add as new sefer</Button></form>
              {s.matchedSeferId ? <form action={decideSeferSuggestion}><input type="hidden" name="id" value={s.id}/><input type="hidden" name="action" value="attach"/><Button type="submit" size="sm" variant="outline">Same as {s.matchedName}</Button></form> : null}
              <form action={decideSeferSuggestion}><input type="hidden" name="id" value={s.id}/><input type="hidden" name="action" value="reject"/><Button type="submit" size="sm" variant="outline">Reject</Button></form>
            </div>
          </CardContent></Card>
        ))}
      </section>
    </main>
  );
}

export default function AdminSefersPage() {
  return <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}><SefersContent /></Suspense>;
}
