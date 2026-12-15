import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { confirmPlacementTutor, remindBusinessPlacement } from '../actions-features';
import { withdrawApplication, replyToBusinessNote } from './actions';
import { getStrings } from '@/lib/i18n';

type ApplicationStageEvent = { stage: string; createdAt: Date };

function ApplicationStageHistory({ events }: { events: ApplicationStageEvent[] }) {
  if (!events.length) return null;
  return (
    <div className="rounded-lg bg-muted/30 p-3 text-xs">
      <p className="mb-2 font-medium">Application history</p>
      <ol className="space-y-1.5 text-muted-foreground">
        {events.slice(0, 5).map((event, index) => (
          <li key={`${event.createdAt.toISOString()}-${index}`}>
            <span className="font-medium text-foreground">{event.stage.toLowerCase().replaceAll('_', ' ')}</span>
            {' · '}{new Date(event.createdAt).toLocaleString('en-GB')}
          </li>
        ))}
      </ol>
    </div>
  );
}

async function MyApplications({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; minPay?: string; replied?: string; withdrawn?: string }> }) {
  const params = await searchParams;
  const allowedStatuses = ['PENDING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN'];
  const statusFilter = allowedStatuses.includes(params.status ?? '') ? params.status! : 'ALL';
  const searchTerm = String(params.q ?? '').trim().slice(0, 80);
  const minPayValue = Number(params.minPay);
  const minPay = Number.isFinite(minPayValue) && minPayValue > 0 ? Math.min(Math.floor(minPayValue), 1000000) : 0;
  const { t } = await getStrings();
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor/applications');
  const statusHref = (status: string) => `/tutor/applications?status=${status}&q=${encodeURIComponent(searchTerm)}&minPay=${minPay || ''}`;

  // Status counts and the filtered application list do not depend on each other.
  const [statusResult, applicationsResult] = await Promise.all([
    pool.query<{ status: string; count: number }>(
      `SELECT a.status, count(*)::int AS count
       FROM "OfferApplication" a
       JOIN "TelegramSubscriber" s ON s.id = a."subscriberId"
       WHERE s."telegramId" = $1
       GROUP BY a.status`,
      [Number(session.telegramId)],
    ),
    pool.query<{
      offerId: string; title: string; subCity: string; salaryUnit: string; salaryAmountEtb: number; monthlySalaryEtb: number; status: string; appliedAt: Date; decidedAt: Date | null; ownerNote: string | null; tutorReply: string | null; tutorConfirmedAt: Date | null; ownerConfirmedAt: Date | null; lastReminderAt: Date | null;
    }>(
      `SELECT t.id AS "offerId", t.title, t."subCity", t."salaryUnit", t."salaryAmountEtb", t."monthlySalaryEtb", a.status, a."appliedAt", a."decidedAt", a."ownerNote",
              (SELECT e.metadata->>'reply' FROM "AuditEvent" e
               WHERE e.action = 'APPLICANT_NOTE_REPLIED_BY_TUTOR'
                 AND e.metadata->>'offerId' = t.id
                 AND e.metadata->>'tutorTelegramId' = s."telegramId"::text
                 AND e.metadata->>'noteAtReply' = a."ownerNote"
               ORDER BY e."createdAt" DESC LIMIT 1) AS "tutorReply",
              p."tutorConfirmedAt", p."ownerConfirmedAt",
              (SELECT max(e."createdAt") FROM "AuditEvent" e
               WHERE e.action = 'PLACEMENT_REMINDER_SENT_BY_TUTOR'
                 AND e.metadata->>'offerId' = t.id
                 AND e.metadata->>'tutorTelegramId' = s."telegramId"::text) AS "lastReminderAt"
       FROM "OfferApplication" a
       JOIN "TelegramSubscriber" s ON s.id = a."subscriberId"
       JOIN "TutoringOffer" t ON t.id = a."offerId"
       LEFT JOIN "PlacementOutcome" p ON p."subscriberId" = s.id AND p."offerId" = a."offerId"
       WHERE s."telegramId" = $1
         AND ($2 = 'ALL' OR a.status = $2)
         AND ($3 = '' OR t.title ILIKE '%' || $3 || '%' OR t."subCity" ILIKE '%' || $3 || '%')
         AND ($4 = 0 OR t."monthlySalaryEtb" >= $4)
       ORDER BY a."appliedAt" DESC
       LIMIT 100`,
      [Number(session.telegramId), statusFilter, searchTerm, minPay],
    ),
  ]);
  const statusRows = statusResult.rows;
  const statusCounts = Object.fromEntries(statusRows.map((row) => [row.status, row.count]));
  const rows = applicationsResult.rows;
  const offerIds = rows.map((row) => row.offerId);
  const { rows: historyRows } = offerIds.length ? await pool.query<{ offerId: string; stage: string; createdAt: Date }>(
    `SELECT metadata->>'offerId' AS "offerId", metadata->>'stage' AS stage, "createdAt"
     FROM "AuditEvent"
     WHERE action IN ('APPLICANT_STAGE_UPDATED', 'TUTOR_APPLICATION_WITHDRAWN')
       AND metadata->>'tutorTelegramId' = $1
       AND metadata->>'offerId' = ANY($2::text[])
     ORDER BY "createdAt" DESC LIMIT 300`,
    [String(session.telegramId), offerIds],
  ) : { rows: [] as { offerId: string; stage: string; createdAt: Date }[] };
  const historyByOffer = new Map<string, ApplicationStageEvent[]>();
  for (const event of historyRows) {
    const existing = historyByOffer.get(event.offerId) ?? [];
    existing.push({ stage: event.stage ?? 'UPDATED', createdAt: event.createdAt });
    historyByOffer.set(event.offerId, existing);
  }

  return (
    <main className="wide space-y-6 pb-16">
      <Link href="/tutor" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground"><ArrowLeft className="h-4 w-4" /> {t.backToOffers}</Link>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{t.applicationsTitle}</h1>
        <p className="text-sm text-muted-foreground">{t.applicationsSub}</p>
      </div>
      {params.replied === '1' ? <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Your reply was sent to the business.</p> : null}
      {params.withdrawn === '1' ? <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Your application was withdrawn.</p> : null}
      <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {([{ key: 'PENDING', label: 'Pending' }, { key: 'ACCEPTED', label: 'Accepted' }, { key: 'REJECTED', label: 'Rejected' }, { key: 'WITHDRAWN', label: 'Withdrawn' }] as const).map((item) => (
          <Link key={item.key} href={statusHref(item.key)} aria-current={statusFilter === item.key ? 'page' : undefined} className={`rounded-xl border p-3 transition hover:border-primary/50 ${statusFilter === item.key ? 'border-primary bg-primary/5' : ''}`}>
            <p className="text-xs text-muted-foreground">{item.label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{statusCounts[item.key] ?? 0}</p>
          </Link>
        ))}
      </section>
      <form method="get" className="grid gap-2 rounded-xl border p-3 sm:grid-cols-[1fr_160px_190px_auto]">
        <input name="q" defaultValue={searchTerm} maxLength={80} placeholder="Search offer title or area…" className="h-10 min-w-0 rounded-lg border border-input bg-background px-3 text-sm"/>
        <select name="status" defaultValue={statusFilter} className="h-10 rounded-lg border border-input bg-background px-3 text-sm"><option value="ALL">All statuses</option><option value="PENDING">Pending</option><option value="ACCEPTED">Accepted</option><option value="REJECTED">Rejected</option><option value="WITHDRAWN">Withdrawn</option></select>
        <input type="number" name="minPay" min="0" max="1000000" step="100" defaultValue={minPay || ""} placeholder="Minimum ETB/month" aria-label="Minimum monthly pay in ETB" className="h-10 rounded-lg border border-input bg-background px-3 text-sm"/>
        <Button type="submit" variant="outline">Filter</Button>
        {(searchTerm || statusFilter !== 'ALL' || minPay > 0) ? <Button asChild type="button" variant="ghost"><Link href="/tutor/applications">Clear filters</Link></Button> : null}
      </form>
      <p className="text-xs text-muted-foreground">Showing {rows.length} application{rows.length === 1 ? '' : 's'}{rows.length === 100 ? ' · latest 100' : ''}.</p>
      {rows.length === 0 ? (
        <Card><CardContent className="p-8 text-center text-muted-foreground">{searchTerm || statusFilter !== 'ALL' || minPay > 0 ? 'No applications match these filters. Try changing or clearing your filters.' : t.noApplications}</CardContent></Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {rows.map((r) => (
            <li key={r.offerId}>
              <Card>
                <CardContent className="space-y-3 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Link href={`/tutor/offers/${r.offerId}`} className="font-semibold underline-offset-4 hover:underline">{r.title}</Link>
                      <p className="text-xs text-muted-foreground">{r.subCity} · {Number(r.salaryAmountEtb).toLocaleString('en-ET')} ETB/{r.salaryUnit === 'HOUR' ? 'hour' : 'month'} · submitted {new Date(r.appliedAt).toLocaleDateString('en-GB')}{r.decidedAt ? ` · ${r.status.toLowerCase()} ${new Date(r.decidedAt).toLocaleDateString('en-GB')}` : ''}</p>
                    </div>
                    <Badge variant={r.status === 'ACCEPTED' ? 'success' : r.status === 'REJECTED' || r.status === 'WITHDRAWN' ? 'secondary' : 'warning'}>{r.status.toLowerCase()}</Badge>
                  </div>
                  <ApplicationStageHistory events={historyByOffer.get(r.offerId) ?? []} />
                  {r.status === 'PENDING' ? <form action={withdrawApplication} className="border-t pt-3"><input type="hidden" name="offerId" value={r.offerId} /><Button type="submit" size="sm" variant="outline">Withdraw application</Button></form> : null}
                  {r.ownerNote ? <div className="space-y-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
                    <p className="font-medium">Note from the business</p><p className="whitespace-pre-wrap">{r.ownerNote}</p>
                    {r.tutorReply ? <p className="border-t border-emerald-200 pt-2"><span className="font-medium">Your latest reply:</span> {r.tutorReply}</p> : null}
                    <form action={replyToBusinessNote} className="space-y-2 border-t border-emerald-200 pt-2">
                      <input type="hidden" name="offerId" value={r.offerId}/>
                      <label className="block text-xs font-medium">Reply to the business
                        <textarea name="reply" maxLength={500} rows={2} defaultValue={r.tutorReply ?? ''} placeholder="Write a short reply or follow-up…" className="mt-1 w-full rounded-lg border border-emerald-200 bg-white p-2 text-sm text-foreground"/>
                      </label>
                      <Button type="submit" size="sm" variant="outline">{r.tutorReply ? 'Send updated reply' : 'Send reply'}</Button>
                    </form>
                  </div> : null}
                  {r.status === 'ACCEPTED' ? (
                    r.tutorConfirmedAt ? (
                      <div className="space-y-2">
                        <p className="text-sm text-muted-foreground">{r.ownerConfirmedAt ? "Placement confirmed by both sides." : "You confirmed this placement. The business still needs to confirm."}</p>
                        {!r.ownerConfirmedAt ? (
                          r.lastReminderAt && new Date(r.lastReminderAt).getTime() > Date.now() - 24 * 60 * 60 * 1000 ?
                            <p className="text-xs text-muted-foreground">Reminder sent {new Date(r.lastReminderAt).toLocaleString("en-GB")}. You can remind the business again after 24 hours.</p> :
                            <form action={remindBusinessPlacement}>
                              <input type="hidden" name="offerId" value={r.offerId} />
                              <Button type="submit" size="sm" variant="outline">Remind business to confirm</Button>
                            </form>
                        ) : null}
                      </div>
                    ) : (
                      <form action={confirmPlacementTutor}>
                        <input type="hidden" name="offerId" value={r.offerId} />
                        <Button type="submit" size="sm">{t.placementStart}</Button>
                      </form>
                    )
                  ) : null}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

export default function MyApplicationsPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; minPay?: string; replied?: string; withdrawn?: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <MyApplications searchParams={searchParams} />
    </Suspense>
  );
}
