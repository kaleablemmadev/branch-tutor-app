import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, Lock } from 'lucide-react';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { DOCUMENT_KINDS, activeDocuments } from '@/lib/documents';
import UploadSlot from './UploadSlot';
import { Card, CardContent } from '@/components/ui/card';

async function DocumentsContent() {
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor/documents');
  const { rows } = await pool.query<{ id: string }>(`SELECT id FROM "TelegramSubscriber" WHERE "telegramId" = $1 AND "subCity" IS NOT NULL`, [Number(session.telegramId)]);
  if (!rows[0]) redirect('/register/tutor');

  const docs = await activeDocuments(rows[0].id);
  const byKind = new Map(docs.map((d) => [d.kind, d]));

  return (
    <main className="wide space-y-6">
      <Link href="/tutor" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to offers
      </Link>
      <header className="rise space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Your documents</h1>
        <p className="text-muted-foreground">Upload once. They are attached automatically when you apply, so you never upload them again.</p>
      </header>
      <Card className="rise">
        <CardContent className="flex items-start gap-3 p-4 text-sm">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <p>Only the business you apply to can see your documents, and only after you apply. They are never public.</p>
        </CardContent>
      </Card>
      <div className="grid gap-3 md:grid-cols-2">
        {DOCUMENT_KINDS.map((k) => {
          const d = byKind.get(k.key);
          return (
            <UploadSlot
              key={k.key}
              kind={k.key}
              label={k.label}
              hint={k.hint}
              docId={d?.id ?? null}
              uploadedAt={d ? new Date(d.createdAt).toISOString() : null}
            />
          );
        })}
      </div>
    </main>
  );
}

export default function TutorDocuments() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <DocumentsContent />
    </Suspense>
  );
}
