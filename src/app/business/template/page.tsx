import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { getBusinessAccess } from '@/lib/business-access';
import { DEFAULT_OFFER_TEMPLATE, OFFER_TEMPLATE_PLACEHOLDERS } from '@/lib/offer-template';
import { saveOfferTemplate } from './actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

const ERRORS: Record<string, string> = {
  permission: 'Only the owner or an editor can change the posting template.',
  length: 'The template must be between 20 and 4000 characters.',
  placeholder: 'Unknown placeholders:',
};

export default function TemplatePage({ searchParams }: { searchParams: Promise<{ error?: string; bad?: string; saved?: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <TemplateContent searchParams={searchParams} />
    </Suspense>
  );
}

async function TemplateContent({ searchParams }: { searchParams: Promise<{ error?: string; bad?: string; saved?: string }> }) {
  await connection();
  const session = await getSession();
  if (!session) redirect('/signin?next=/business/template');
  const access = await getBusinessAccess(session.telegramId);
  if (!access) redirect('/register/business');

  const { rows } = await pool.query<{ postTemplate: string | null }>(
    `SELECT "postTemplate" FROM "Organization" WHERE id = $1`,
    [access.organizationId],
  );
  const current = rows[0]?.postTemplate || DEFAULT_OFFER_TEMPLATE;
  const canEdit = access.permissions.includes('offers:edit');
  const { error, bad, saved } = await searchParams;
  const message = error && ERRORS[error] ? `${ERRORS[error]}${error === 'placeholder' && bad ? ` ${decodeURIComponent(bad)}` : ''}` : null;

  return (
    <main className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-2">
        <Link href="/business" className="text-sm text-primary underline">← Business</Link>
        <h1 className="text-3xl font-semibold tracking-tight">Offer template</h1>
        <p className="text-sm text-muted-foreground">
          Every offer you post uses this layout. Replace the values with placeholders such as {'{SUB_CITY}'} and {'{MONTHLY_SALARY}'}.
          Supported: {OFFER_TEMPLATE_PLACEHOLDERS.map((p) => `{${p}}`).join(', ')}.
        </p>
      </header>

      {saved ? <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Template saved. New offers will use it.</p> : null}
      {message ? <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{message}</p> : null}

      <Card>
        <CardContent className="p-6">
          <form action={saveOfferTemplate} className="space-y-4">
            <textarea name="template" required minLength={20} maxLength={4000} rows={16} defaultValue={current} disabled={!canEdit} className="w-full rounded-xl border border-input bg-background p-3 font-mono text-xs disabled:opacity-60" />
            {canEdit ? <Button type="submit" size="lg" className="w-full">Save template</Button> : <p className="text-sm text-muted-foreground">You can view the template. Ask the owner to change it.</p>}
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
