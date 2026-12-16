import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';
import Link from 'next/link';
import { getSession } from '@/lib/session';
import { sendBroadcast } from './actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

const ERRORS: Record<string, string> = {
  audience: 'Choose who should receive the message.',
  length: 'The message must be between 5 and 1000 characters.',
  confirm: 'Tick the confirmation box before sending.',
};

export default function BroadcastPage({ searchParams }: { searchParams: Promise<{ error?: string; queued?: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <BroadcastContent searchParams={searchParams} />
    </Suspense>
  );
}

async function BroadcastContent({ searchParams }: { searchParams: Promise<{ error?: string; queued?: string }> }) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/admin/broadcast');
  const adminId = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);
  if (!adminId || Number(session.telegramId) !== adminId) notFound();

  const { error, queued } = await searchParams;
  const message = error && ERRORS[error] ? ERRORS[error] : null;

  return (
    <main className="mx-auto max-w-2xl space-y-6">
      <header className="space-y-2">
        <Link href="/admin?tab=operations" className="text-sm text-primary underline">← Admin</Link>
        <h1 className="text-3xl font-semibold tracking-tight">Broadcast message</h1>
        <p className="text-sm text-muted-foreground">Messages go into the outbox and are sent by the bot at a safe pace. Recipients who blocked the bot will fail quietly.</p>
      </header>

      {queued !== undefined ? (
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Queued for {Number(queued).toLocaleString()} recipient{Number(queued) === 1 ? '' : 's'}.</p>
      ) : null}
      {message ? <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{message}</p> : null}

      <Card>
        <CardContent className="p-6">
          <form action={sendBroadcast} className="space-y-5">
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-medium">Who should receive it?</legend>
              {[
                ['agencies', 'Active businesses'],
                ['tutors', 'Tutors (active and paused)'],
                ['parents', 'Parents'],
                ['all', 'Everyone'],
              ].map(([value, label]) => (
                <label key={value} className="flex items-center gap-2 text-sm">
                  <input type="radio" name="audience" value={value} required /> {label}
                </label>
              ))}
            </fieldset>
            <div className="space-y-2">
              <label htmlFor="text" className="text-sm font-medium">Message (up to 1000 characters)</label>
              <textarea id="text" name="text" required minLength={5} maxLength={1000} rows={6} className="w-full rounded-xl border border-input bg-background px-3 py-3 text-sm" />
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="confirmed" value="yes" required className="mt-0.5" /> I have checked the audience and the wording. This cannot be undone once queued.
            </label>
            <Button type="submit" size="lg" className="w-full">Queue broadcast</Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
