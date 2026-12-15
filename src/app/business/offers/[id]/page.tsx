import { connection } from 'next/server';
import { Suspense } from 'react';
import Link from 'next/link';
import { Edit3, Users } from 'lucide-react';
import { redirect, notFound } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { getBusinessAccess } from '@/lib/business-access';
import { listApplicants, DOC_LABEL } from '@/lib/applicants';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import DownloadButtons from './DownloadButtons';
import ExternalTutorInviteManager from './ExternalTutorInviteManager';
import ApplicantComparison from './ApplicantComparison';
import ExternalApplicantComparison from './ExternalApplicantComparison';
import BulkApplicantReview from './BulkApplicantReview';
import { saveOwnerNote, saveExternalOwnerNote, confirmPlacementOwner, remindTutorPlacement, updateApplicantStage, updateExternalApplicantStage, setOfferStatus } from './actions';
import ApplicantSummary from './ApplicantSummary';

type StageHistoryEvent = { tutorTelegramId: string | null; externalApplicantId: string | null; stage: string | null; createdAt: Date };

function ApplicantStageHistory({ events }: { events: StageHistoryEvent[] }) {
  const recent = events.slice(0, 4);
  if (!recent.length) return null;
  return (
    <div className="rounded-lg bg-muted/30 p-3 text-xs">
      <p className="mb-2 font-medium">Recent stage history</p>
      <ol className="space-y-1.5 text-muted-foreground">
        {recent.map((event, index) => (
          <li key={`${event.createdAt.toISOString()}-${index}`}>
            <span className="font-medium text-foreground">{(event.stage ?? 'Updated').toLowerCase().replaceAll('_', ' ')}</span>
            {' · '}{new Date(event.createdAt).toLocaleString('en-GB')}
          </li>
        ))}
      </ol>
    </div>
  );
}


async function Applicants({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ updated?: string; stage?: string; q?: string; source?: string }> }) {
  await connection();
  const session = await getSession();
  if (!session) redirect('/signin?next=/business');
  const { id } = await params;
  const { updated, stage, q, source } = await searchParams;
  const sourceFilter = ['REGISTERED', 'EXTERNAL'].includes(source ?? '') ? source! : 'ALL';
  const stageOptions = ['NEW', 'REVIEWING', 'SHORTLISTED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN'];
  const stageFilter = stageOptions.includes(stage ?? '') ? stage! : 'ALL';
  const searchTerm = String(q ?? '').trim().slice(0, 80).toLocaleLowerCase();
  const access = await getBusinessAccess(session.telegramId);
  const canEditOffers = access?.permissions.includes('offers:edit') ?? false;
  const canViewApplicants = access?.permissions.some((permission) => permission === 'applicants:view' || permission === 'applicants:manage') ?? false;
  const canManageApplicants = access?.permissions.includes('applicants:manage') ?? false;
  const canManageInvites = access?.permissions.includes('invites:manage') ?? false;

  const { rows } = await pool.query<{ title: string; subCity: string; status: string }>(
    `SELECT t.title, t."subCity", t.status FROM "TutoringOffer" t
     JOIN "Organization" o ON o.id = t."organizationId"
     WHERE t.id = $1 AND (o."telegramUserId" = $2 OR EXISTS (
       SELECT 1 FROM "OrganizationMember" m
       WHERE m."organizationId" = o.id AND m."telegramUserId" = $2
         AND m."revokedAt" IS NULL
         AND m.permissions && ARRAY['offers:view','offers:create','applicants:view','applicants:manage','offers:edit','invites:manage']::text[]
     ))`,
    [id, Number(session.telegramId)],
  );
  if (!rows[0]) notFound();
  const applicants = canViewApplicants ? await listApplicants(id, Number(session.telegramId)) : [];
  const externalApplicants = canViewApplicants ? (await pool.query<{
    id: string; fullName: string; phoneNumber: string; subCity: string; grades: string[];
    subjects: string[]; gender: string | null; experience: string | null; message: string | null; ownerNote: string | null;
    pipelineStage: 'NEW' | 'REVIEWING' | 'SHORTLISTED' | 'ACCEPTED' | 'REJECTED'; createdAt: Date;
  }>(
    `SELECT a.id, a."fullName", a."phoneNumber", a."subCity", a.grades, a.subjects,
            a.gender, a.experience, a.message, a."ownerNote", a."pipelineStage", a."createdAt"
     FROM "ExternalTutorApplication" a
     JOIN "TutoringOffer" t ON t.id = a."offerId"
     JOIN "Organization" o ON o.id = t."organizationId"
     WHERE a."offerId" = $1 AND (o."telegramUserId" = $2 OR EXISTS (
       SELECT 1 FROM "OrganizationMember" m
       WHERE m."organizationId" = o.id AND m."telegramUserId" = $2
         AND m."revokedAt" IS NULL AND m.permissions && ARRAY['applicants:view','applicants:manage']::text[]
     ))
     ORDER BY a."createdAt" DESC`,
    [id, Number(session.telegramId)],
  )).rows : [];

  const { rows: stageHistory } = canViewApplicants ? await pool.query<StageHistoryEvent>(
    `SELECT metadata->>'tutorTelegramId' AS "tutorTelegramId",
            metadata->>'externalApplicantId' AS "externalApplicantId",
            metadata->>'stage' AS stage, "createdAt"
     FROM "AuditEvent"
     WHERE metadata->>'offerId' = $1
       AND action IN ('APPLICANT_STAGE_UPDATED', 'EXTERNAL_APPLICANT_STAGE_UPDATED')
       AND (metadata ? 'tutorTelegramId' OR metadata ? 'externalApplicantId')
     ORDER BY "createdAt" DESC LIMIT 500`,
    [id],
  ) : { rows: [] as StageHistoryEvent[] };

  const matchesText = (values: unknown[]) => !searchTerm || values.some((value) => String(value ?? '').toLocaleLowerCase().includes(searchTerm));
  const filteredApplicants = applicants.filter((a) =>
    (stageFilter === 'ALL' || a.pipelineStage === stageFilter) &&
    sourceFilter !== 'EXTERNAL' &&
    matchesText([a.name, a.subCity, a.seferName, ...a.grades, a.gender, a.phone]));
  const filteredExternalApplicants = externalApplicants.filter((a) =>
    (stageFilter === 'ALL' || a.pipelineStage === stageFilter) &&
    sourceFilter !== 'REGISTERED' &&
    matchesText([a.fullName, a.phoneNumber, a.subCity, ...a.grades, ...a.subjects, a.gender]));
  const filteredTotal = filteredApplicants.length + filteredExternalApplicants.length;
  const stageHref = (value: string) => {
    const params = new URLSearchParams();
    if (value !== 'ALL') params.set('stage', value);
    if (searchTerm) params.set('q', q ?? '');
    if (sourceFilter !== 'ALL') params.set('source', sourceFilter);
    const query = params.toString();
    return `/business/offers/${id}${query ? `?${query}` : ''}#applicants`;
  };

  return (
    <main className="wide space-y-6 pb-16">
      <Link href="/business" className="text-sm text-muted-foreground hover:text-foreground">← Back to offers</Link>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Badge variant={rows[0].status === 'OPEN' ? 'success' : 'secondary'}>{rows[0].status.toLowerCase()}</Badge>
            <span className="text-xs text-muted-foreground">{rows[0].subCity}</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{rows[0].title}</h1>
          {canViewApplicants ? <p className="text-sm text-muted-foreground">{applicants.length + externalApplicants.length} applicant{applicants.length + externalApplicants.length === 1 ? '' : 's'}</p> : <p className="text-sm text-muted-foreground">Applicant details are restricted for your role.</p>}
          {canViewApplicants ? <Button asChild size="sm" variant="outline" className="mt-2"><a href={`/api/business/offers/${id}/applicants.csv`}>Export applicants CSV</a></Button> : null}
        </div>
        {canEditOffers ? <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline"><Link href={`/business/offers/${id}/edit`}><Edit3 className="h-4 w-4" /> Edit offer</Link></Button>
          <form action={setOfferStatus}>
            <input type="hidden" name="offerId" value={id} />
            <input type="hidden" name="status" value={rows[0].status === 'OPEN' ? 'CLOSED' : 'OPEN'} />
            <Button type="submit" variant="outline">{rows[0].status === 'OPEN' ? 'Close offer' : 'Reopen offer'}</Button>
          </form>
        </div> : null}
      </div>
      {updated === '1' ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Offer updated successfully.</p> : null}

      {canViewApplicants ? (
      <section className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {([
          ['NEW', 'New', 'text-sky-700'],
          ['REVIEWING', 'Reviewing', 'text-amber-700'],
          ['SHORTLISTED', 'Shortlisted', 'text-violet-700'],
          ['ACCEPTED', 'Accepted', 'text-emerald-700'],
          ['REJECTED', 'Rejected', 'text-rose-700'],
          ['WITHDRAWN', 'Withdrawn', 'text-muted-foreground'],
        ] as const).map(([stage, label, color]) => (
          <Link key={stage} href={stageHref(stage)} aria-label={`Show ${label.toLowerCase()} applicants`} className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Card className={stageFilter === stage ? 'border-primary ring-1 ring-primary/30' : 'transition-colors hover:border-primary/50'}>
              <CardContent className="flex items-center justify-between p-4">
                <div><p className="text-xs text-muted-foreground">{label}</p><p className={`mt-1 text-2xl font-semibold tabular-nums ${color}`}>{applicants.filter((a) => a.pipelineStage === stage).length + externalApplicants.filter((a) => a.pipelineStage === stage).length}</p></div>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardContent>
            </Card>
          </Link>
        ))}
      </section>
      ) : (
        <Card><CardContent className="p-4 text-sm text-muted-foreground">You can view this offer, but your team permissions do not include applicant access.</CardContent></Card>
      )}

      {canViewApplicants ? <Card id="applicants"><CardContent className="space-y-3 p-4"><div><p className="font-semibold">Find applicants</p><p className="text-xs text-muted-foreground">Filter registered and external applicants by stage or search their name, location, grade, subject or revealed contact details.</p></div><form method="get" className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_160px_160px_auto]"><input name="q" defaultValue={q ?? ''} maxLength={80} placeholder="Name, location, grade, subject…" className="h-10 min-w-0 rounded-lg border bg-background px-3 text-sm"/><select name="stage" defaultValue={stageFilter} className="h-10 rounded-lg border bg-background px-3 text-sm"><option value="ALL">All stages</option>{stageOptions.map((value) => <option key={value} value={value}>{value.replaceAll('_',' ').toLowerCase()}</option>)}</select><select name="source" defaultValue={sourceFilter} aria-label="Applicant source" className="h-10 rounded-lg border bg-background px-3 text-sm"><option value="ALL">All sources</option><option value="REGISTERED">Branch Tutor accounts</option><option value="EXTERNAL">External applicants</option></select><Button type="submit" size="sm">Filter</Button>{searchTerm || stageFilter !== 'ALL' || sourceFilter !== 'ALL' ? <Button asChild type="button" size="sm" variant="ghost"><Link href={`/business/offers/${id}#applicants`}>Clear filters</Link></Button> : null}</form><p className="text-xs text-muted-foreground" aria-live="polite">Showing {filteredTotal} {sourceFilter === 'ALL' ? 'applicants' : sourceFilter === 'REGISTERED' ? 'registered applicants' : 'external applicants'} of {applicants.length + externalApplicants.length} total.</p></CardContent></Card> : null}
      {canManageInvites ? <ExternalTutorInviteManager offerId={id} offerOpen={rows[0].status === 'OPEN'} /> : null}
      {canViewApplicants ? <ApplicantComparison applicants={filteredApplicants} /> : null}
      {canViewApplicants ? <ExternalApplicantComparison applicants={filteredExternalApplicants} /> : null}
      {canManageApplicants ? <BulkApplicantReview offerId={id} registered={filteredApplicants.filter((a) => a.status === 'PENDING').map((a) => ({ id: a.tutorId, name: a.name, stage: a.pipelineStage }))} external={filteredExternalApplicants.filter((a) => !['ACCEPTED', 'REJECTED'].includes(a.pipelineStage)).map((a) => ({ id: a.id, name: a.fullName, stage: a.pipelineStage }))} /> : null}

      {filteredExternalApplicants.length ? (
        <section className="space-y-3">
          <div><h2 className="text-xl font-semibold tracking-tight">External tutor applications</h2><p className="text-sm text-muted-foreground">Applications submitted through private links by tutors without a Branch Tutor account.</p></div>
          <ul className="grid gap-4 md:grid-cols-2">
            {filteredExternalApplicants.map((a) => (
              <li key={a.id}>
                <Card><CardContent className="space-y-3 p-5">
                  <div className="flex items-start justify-between gap-3"><div><p className="font-semibold">{a.fullName}</p><p className="text-xs text-muted-foreground">Applied {new Date(a.createdAt).toLocaleDateString('en-GB')}</p></div><Badge variant={a.pipelineStage === 'ACCEPTED' ? 'success' : a.pipelineStage === 'REJECTED' ? 'secondary' : 'warning'}>{a.pipelineStage.toLowerCase()}</Badge></div>
                  <dl className="grid grid-cols-2 gap-2 text-sm">
                    <dt className="text-muted-foreground">Phone</dt><dd><a href={`tel:${a.phoneNumber}`} className="underline-offset-4 hover:underline">{a.phoneNumber}</a></dd>
                    <dt className="text-muted-foreground">Sub-city</dt><dd>{a.subCity}</dd>
                    <dt className="text-muted-foreground">Grades</dt><dd>{a.grades.join(', ')}</dd>
                    <dt className="text-muted-foreground">Subjects</dt><dd>{a.subjects.join(', ')}</dd>
                    {a.gender ? <><dt className="text-muted-foreground">Gender</dt><dd>{a.gender}</dd></> : null}
                  </dl>
                  {a.experience ? <div className="rounded-lg bg-muted/40 p-3 text-sm"><p className="mb-1 text-xs font-medium text-muted-foreground">Experience</p>{a.experience}</div> : null}
                  {a.message ? <div className="rounded-lg bg-muted/40 p-3 text-sm"><p className="mb-1 text-xs font-medium text-muted-foreground">Message</p>{a.message}</div> : null}
                  {a.ownerNote ? <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm"><p className="mb-1 text-xs font-medium text-muted-foreground">Agency note · private</p><p className="whitespace-pre-wrap">{a.ownerNote}</p></div> : null}
                  <ApplicantStageHistory events={stageHistory.filter((event) => event.externalApplicantId === a.id)} />
                  {canManageApplicants ? <form action={saveExternalOwnerNote} className="space-y-2 rounded-xl bg-muted/40 p-3">
                    <input type="hidden" name="offerId" value={id} /><input type="hidden" name="applicantId" value={a.id} />
                    <label className="block space-y-1 text-xs font-medium">Private agency note
                      <textarea name="note" defaultValue={a.ownerNote ?? ''} maxLength={500} rows={3} placeholder="Record follow-up details for your team…" className="w-full rounded-lg border bg-background p-2 text-sm font-normal" />
                    </label>
                    <Button type="submit" size="sm" variant="outline">Save private note</Button>
                  </form> : null}
                  {canManageApplicants && a.pipelineStage !== 'ACCEPTED' && a.pipelineStage !== 'REJECTED' ? (
                    <form action={updateExternalApplicantStage} className="flex items-end gap-2 rounded-xl bg-muted/40 p-3">
                      <input type="hidden" name="offerId" value={id} /><input type="hidden" name="applicantId" value={a.id} />
                      <label className="min-w-0 flex-1 space-y-1 text-xs font-medium">Applicant stage
                        <select name="stage" defaultValue={a.pipelineStage} className="h-10 w-full rounded-lg border bg-background px-3 text-sm">
                          <option value="NEW">New</option><option value="REVIEWING">Reviewing</option><option value="SHORTLISTED">Shortlisted</option><option value="ACCEPTED">Accept</option><option value="REJECTED">Reject</option>
                        </select>
                      </label><Button type="submit" size="sm">Update stage</Button>
                    </form>
                  ) : null}
                </CardContent></Card>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {!canViewApplicants ? null : applicants.length === 0 && externalApplicants.length === 0 ? (
        <Card><CardContent className="p-8 text-center text-muted-foreground">No applicants yet. Tutors who tap Apply will appear here.</CardContent></Card>
      ) : filteredTotal === 0 ? (
        <Card><CardContent className="p-8 text-center text-muted-foreground">No applicants match these filters. Try another stage or search term.</CardContent></Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {filteredApplicants.map((a) => (
            <li key={a.tutorId}>
              <Card>
                <CardContent className="space-y-4 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{a.name}</p>
                      <p className="text-xs text-muted-foreground">Applied {new Date(a.appliedAt).toLocaleDateString('en-GB')}</p>
                    </div>
                    <Badge variant={a.pipelineStage === 'ACCEPTED' ? 'success' : a.pipelineStage === 'REJECTED' ? 'secondary' : a.pipelineStage === 'SHORTLISTED' ? 'default' : a.pipelineStage === 'WITHDRAWN' ? 'secondary' : 'warning'}>{a.pipelineStage.toLowerCase()}</Badge>
                    {a.status === 'PENDING' && Date.now() - new Date(a.appliedAt).getTime() > 3 * 86400000 ? <Badge variant="warning">Waiting 3+ days</Badge> : null}
                  </div>
                  <ApplicantSummary offerId={id} tutorId={a.tutorId} />
                  <dl className="grid grid-cols-2 gap-2 text-sm">
                    <dt className="text-muted-foreground">Sub-city</dt><dd>{a.subCity ?? 'Not set'}</dd>
                    <dt className="text-muted-foreground">Sefer</dt><dd>{a.seferName ?? 'Not set'}</dd>
                    <dt className="text-muted-foreground">Grades</dt><dd>{a.grades.join(', ') || 'Not set'}</dd>
                    <dt className="text-muted-foreground">Gender</dt><dd>{a.gender ?? 'Not set'}</dd>
                    <dt className="text-muted-foreground">Documents</dt>
                    <dd>{a.documents.length ? a.documents.map((d) => DOC_LABEL[d.kind] ?? d.kind).join(', ') : 'None uploaded'}</dd>
                    {a.phone ? (<><dt className="text-muted-foreground">Phone</dt><dd>{a.phone}</dd></>) : null}
                    {a.availability.length ? <><dt className="text-muted-foreground">Availability</dt><dd className="space-y-1">{a.availability.map((slot) => <p key={slot.dayOfWeek}>{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][slot.dayOfWeek]} · {slot.startTime}–{slot.endTime}</p>)}</dd></> : null}
                  </dl>
                  {canManageApplicants && a.status === 'PENDING' ? (
                    <form action={updateApplicantStage} className="flex flex-wrap items-end gap-2 rounded-xl bg-muted/40 p-3">
                      <input type="hidden" name="offerId" value={id} />
                      <input type="hidden" name="tutorId" value={a.tutorId} />
                      <label className="min-w-0 flex-1 space-y-1 text-xs font-medium">
                        Applicant stage
                        <select name="stage" defaultValue={a.pipelineStage} className="h-10 w-full rounded-lg border bg-background px-3 text-sm">
                          <option value="NEW">New</option>
                          <option value="REVIEWING">Reviewing</option>
                          <option value="SHORTLISTED">Shortlisted</option>
                          <option value="ACCEPTED">Accept</option>
                          <option value="REJECTED">Reject</option>
                        </select>
                      </label>
                      <Button type="submit" size="sm">Update stage</Button>
                    </form>
                  ) : null}
                  <ApplicantStageHistory events={stageHistory.filter((event) => event.tutorTelegramId === a.tutorId)} />
                  {a.ownerNote ? <div className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm"><div><p className="mb-1 text-xs font-medium text-muted-foreground">Note from your business</p><p className="whitespace-pre-wrap">{a.ownerNote}</p></div>{a.tutorReply ? <div className="border-t pt-2"><p className="mb-1 text-xs font-medium text-muted-foreground">Tutor&apos;s latest reply</p><p className="whitespace-pre-wrap">{a.tutorReply}</p></div> : <p className="border-t pt-2 text-xs text-muted-foreground">No reply from the tutor yet.</p>}</div> : null}
                  {canManageApplicants ? <form action={saveOwnerNote} className="space-y-2">
                    <input type="hidden" name="offerId" value={id} />
                    <input type="hidden" name="tutorId" value={a.tutorId} />
                    <label className="text-xs font-medium text-muted-foreground" htmlFor={`note-${a.tutorId}`}>Note to the tutor (shown in their applications)</label>
                    <textarea id={`note-${a.tutorId}`} name="note" maxLength={500} rows={2} defaultValue={a.ownerNote ?? ''} className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/20" />
                    <Button type="submit" variant="outline" size="sm">Save note</Button>
                  </form> : null}
                  {a.status === 'ACCEPTED' ? (
                    <p className="text-xs text-muted-foreground">
                      Placement: {a.ownerConfirmedAt ? 'you confirmed' : 'not confirmed by you'} · {a.tutorConfirmedAt ? 'tutor confirmed' : 'not yet confirmed by tutor'}
                    </p>
                  ) : null}
                  {canManageApplicants && a.status === 'ACCEPTED' && a.ownerConfirmedAt && !a.tutorConfirmedAt ? (
                    a.lastAgencyReminderAt && Date.now() - new Date(a.lastAgencyReminderAt).getTime() < 24 * 60 * 60 * 1000 ? (
                      <p className="text-xs text-muted-foreground">Tutor reminder sent. You can send another after 24 hours.</p>
                    ) : (
                      <form action={remindTutorPlacement}>
                        <input type="hidden" name="offerId" value={id} />
                        <input type="hidden" name="tutorId" value={a.tutorId} />
                        <Button type="submit" size="sm" variant="outline">Remind tutor to confirm</Button>
                      </form>
                    )
                  ) : null}
                  {canManageApplicants && a.status === 'ACCEPTED' && !a.ownerConfirmedAt ? (
                    <form action={confirmPlacementOwner}>
                      <input type="hidden" name="offerId" value={id} />
                      <input type="hidden" name="tutorId" value={a.tutorId} />
                      <Button type="submit" size="sm">Confirm placement</Button>
                    </form>
                  ) : null}
                  <DownloadButtons
                    offerId={id}
                    tutorId={a.tutorId}
                    cardHref={`/api/applicants/${id}/${a.tutorId}/card`}
                    pdfHref={a.documents.length ? `/api/applicants/${id}/${a.tutorId}/pdf` : null}
                  />
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

export default function OfferApplicantsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ updated?: string; stage?: string; q?: string; source?: string }> }) {
  return (
    <Suspense fallback={<p className="p-8 text-center text-muted-foreground">Loading applicants…</p>}>
      <Applicants params={params} searchParams={searchParams} />
    </Suspense>
  );
}
