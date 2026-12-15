import { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { retryOutboundMessage } from './actions';

const ADMIN_ID = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);

type MessageRow = {
  id: string;
  recipient: string;
  status: 'PENDING' | 'SENT' | 'FAILED';
  attempts: number;
  nextAttemptAt: Date;
  lastError: string | null;
  createdAt: Date;
  sentAt: Date | null;
};

function formatDate(value: Date | null) {
  return value ? new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Addis_Ababa' }).format(value) : '—';
}

function maskRecipient(value: string) {
  return `••••${value.slice(-3)}`;
}

async function OutboxContent({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/admin/outbox');
  if (!ADMIN_ID || Number(session.telegramId) !== ADMIN_ID) notFound();

  const params = await searchParams;
  const allowed = ['ALL', 'PENDING', 'FAILED', 'SENT'] as const;
  const status = allowed.includes((params.status ?? 'ALL') as typeof allowed[number])
    ? (params.status ?? 'ALL')
    : 'ALL';

  let metrics: { pending: number; failed: number; sent: number; oldestPendingAt: Date | null } | null = null;
  let messages: MessageRow[] = [];
  let migrationMissing = false;

  try {
    const [metricResult, messageResult] = await Promise.all([
      pool.query<{ pending: number; failed: number; sent: number; oldestPendingAt: Date | null }>(`
        SELECT
          count(*) FILTER (WHERE status = 'PENDING')::int AS pending,
          count(*) FILTER (WHERE status = 'FAILED')::int AS failed,
          count(*) FILTER (WHERE status = 'SENT' AND "sentAt" >= current_date)::int AS sent,
          min("createdAt") FILTER (WHERE status = 'PENDING') AS "oldestPendingAt"
        FROM "OutboundMessage"
      `),
      pool.query<MessageRow>(`
        SELECT id::text, recipient::text, status, attempts,
               "nextAttemptAt", "lastError", "createdAt", "sentAt"
        FROM "OutboundMessage"
        WHERE ($1::text = 'ALL' OR status = $1::text)
        ORDER BY
          CASE status WHEN 'FAILED' THEN 0 WHEN 'PENDING' THEN 1 ELSE 2 END,
          "createdAt" DESC
        LIMIT 100
      `, [status]),
    ]);
    metrics = metricResult.rows[0];
    messages = messageResult.rows;
  } catch (error) {
    if ((error as { code?: string }).code === '42P01') migrationMissing = true;
    else throw error;
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link href="/admin" className="text-sm text-muted-foreground hover:text-foreground">← Admin dashboard</Link>
          <h1 className="text-2xl font-semibold tracking-tight">Outbound message delivery</h1>
          <p className="text-sm text-muted-foreground">Monitor Telegram messages queued by the web app. Message contents are intentionally hidden.</p>
        </div>
      </div>

      {migrationMissing ? (
        <Card><CardContent className="space-y-2 p-5">
          <p className="font-semibold">Outbox database migration is not installed.</p>
          <p className="text-sm text-muted-foreground">Apply the approved OutboundMessage migration to the shared database before this dashboard can display delivery status.</p>
        </CardContent></Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Waiting to send</p><p className="mt-1 text-2xl font-semibold tabular-nums">{metrics?.pending ?? 0}</p><p className="mt-1 text-xs text-muted-foreground">Oldest: {formatDate(metrics?.oldestPendingAt ?? null)}</p></CardContent></Card>
            <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Failed</p><p className="mt-1 text-2xl font-semibold tabular-nums">{metrics?.failed ?? 0}</p><p className="mt-1 text-xs text-muted-foreground">Requires manual review</p></CardContent></Card>
            <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Sent today</p><p className="mt-1 text-2xl font-semibold tabular-nums">{metrics?.sent ?? 0}</p><p className="mt-1 text-xs text-muted-foreground">Ethiopia local date</p></CardContent></Card>
          </div>

          <form className="flex flex-wrap items-center gap-2" method="get">
            <label htmlFor="status" className="text-sm font-medium">Show</label>
            <select id="status" name="status" defaultValue={status} className="h-10 rounded-xl border border-input bg-background px-3 text-sm">
              {allowed.map((value) => <option key={value} value={value}>{value === 'ALL' ? 'All messages' : value}</option>)}
            </select>
            <Button type="submit" variant="outline" size="sm">Filter</Button>
          </form>

          <section className="space-y-3">
            {messages.length === 0 ? <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">No messages in this view.</p> : null}
            {messages.map((message) => (
              <Card key={message.id}>
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs">{maskRecipient(message.recipient)}</span>
                      <span className={message.status === 'FAILED' ? 'rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800' : message.status === 'PENDING' ? 'rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800' : 'rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800'}>{message.status}</span>
                      <span className="text-xs text-muted-foreground">Attempt {message.attempts}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">Created {formatDate(message.createdAt)} · Next attempt {formatDate(message.nextAttemptAt)} · Sent {formatDate(message.sentAt)}</p>
                    {message.lastError ? <p className="max-w-2xl break-words text-xs text-red-700">{message.lastError.slice(0, 240)}</p> : null}
                  </div>
                  {message.status === 'FAILED' ? (
                    <form action={retryOutboundMessage}>
                      <input type="hidden" name="messageId" value={message.id} />
                      <Button type="submit" size="sm" variant="outline">Retry message</Button>
                    </form>
                  ) : null}
                </CardContent>
              </Card>
            ))}
          </section>
          <p className="text-xs text-muted-foreground">Only the final three recipient digits are shown. Message bodies and full recipient IDs are not exposed in this dashboard.</p>
        </>
      )}
    </main>
  );
}

export default function AdminOutboxPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  return <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading outbox…</p>}><OutboxContent searchParams={searchParams} /></Suspense>;
}
