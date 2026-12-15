import { Suspense } from 'react';
import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { Card, CardContent } from '@/components/ui/card';
import { DocumentChecker } from './DocumentChecker';

async function DocsContent() {
  await connection();
  const session = await getSession();
  const adminId = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);
  if (!session || !adminId || Number(session.telegramId) !== adminId) notFound();

  const { rows } = await pool.query<{ id: string; name: string | null; docs: number }>(
    `SELECT s.id, s."firstName" AS name, count(d.id)::int AS docs
     FROM "TelegramSubscriber" s JOIN "TutorDocument" d ON d."subscriberId" = s.id AND d."deletedAt" IS NULL
     GROUP BY s.id, s."firstName" ORDER BY max(d."createdAt") DESC LIMIT 100`,
  );
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <h1 className="text-2xl font-semibold">Document checks</h1>
      <p className="text-sm text-muted-foreground">AI reports whether each file looks readable and like a result sheet. It only advises. Nothing is saved or decided.</p>
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">No tutor documents yet.</p> : null}
      {rows.map((r) => (
        <Card key={r.id}><CardContent className="space-y-3 p-4">
          <p className="font-medium">{r.name ?? 'Tutor'} <span className="text-xs text-muted-foreground">· {r.docs} file(s)</span></p>
          <DocumentChecker subscriberId={r.id} />
        </CardContent></Card>
      ))}
    </main>
  );
}

export default function AdminDocumentsPage() {
  return <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}><DocsContent /></Suspense>;
}
