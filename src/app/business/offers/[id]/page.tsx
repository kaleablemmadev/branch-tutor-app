import { connection } from 'next/server';
import { Suspense } from 'react';
import Link from 'next/link';
import { redirect, notFound } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { listApplicants, DOC_LABEL } from '@/lib/applicants';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import DownloadButtons from './DownloadButtons';
import { saveOwnerNote, confirmPlacementOwner } from './actions';

async function Applicants({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const session = await getSession();
  if (!session) redirect('/signin?next=/business');
  const { id } = await params;

  const { rows } = await pool.query<{ title: string; subCity: string }>(
    `SELECT t.title, t."subCity" FROM "TutoringOffer" t
     JOIN "Organization" o ON o.id = t."organizationId"
     WHERE t.id = $1 AND o."telegramUserId" = $2`,
    [id, Number(session.telegramId)],
  );
  if (!rows[0]) notFound();
  const applicants = await listApplicants(id, Number(session.telegramId));

  return (
    <main className="wide space-y-6 pb-16">
      <Link href="/business" className="text-sm text-muted-foreground hover:text-foreground">← Back to offers</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{rows[0].title}</h1>
        <p className="text-sm text-muted-foreground">{rows[0].subCity} · {applicants.length} applicant{applicants.length === 1 ? '' : 's'}</p>
      </div>

      {applicants.length === 0 ? (
        <Card><CardContent className="p-8 text-center text-muted-foreground">No applicants yet. Tutors who tap Apply will appear here.</CardContent></Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {applicants.map((a) => (
            <li key={a.tutorId}>
              <Card>
                <CardContent className="space-y-4 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{a.name}</p>
                      <p className="text-xs text-muted-foreground">Applied {new Date(a.appliedAt).toLocaleDateString('en-GB')}</p>
                    </div>
                    <Badge variant={a.status === 'ACCEPTED' ? 'success' : a.status === 'REJECTED' ? 'secondary' : 'warning'}>{a.status.toLowerCase()}</Badge>
                    {a.status === 'PENDING' && Date.now() - new Date(a.appliedAt).getTime() > 3 * 86400000 ? <Badge variant="warning">Waiting 3+ days</Badge> : null}
                  </div>
                  <dl className="grid grid-cols-2 gap-2 text-sm">
                    <dt className="text-muted-foreground">Sub-city</dt><dd>{a.subCity ?? 'Not set'}</dd>
                    <dt className="text-muted-foreground">Sefer</dt><dd>{a.seferName ?? 'Not set'}</dd>
                    <dt className="text-muted-foreground">Grades</dt><dd>{a.grades.join(', ') || 'Not set'}</dd>
                    <dt className="text-muted-foreground">Gender</dt><dd>{a.gender ?? 'Not set'}</dd>
                    <dt className="text-muted-foreground">Documents</dt>
                    <dd>{a.documents.length ? a.documents.map((d) => DOC_LABEL[d.kind] ?? d.kind).join(', ') : 'None uploaded'}</dd>
                    {a.phone ? (<><dt className="text-muted-foreground">Phone</dt><dd>{a.phone}</dd></>) : null}
                  </dl>
                  <form action={saveOwnerNote} className="space-y-2">
                    <input type="hidden" name="offerId" value={id} />
                    <input type="hidden" name="tutorId" value={a.tutorId} />
                    <label className="text-xs font-medium text-muted-foreground" htmlFor={`note-${a.tutorId}`}>Note to the tutor (shown in their applications)</label>
                    <textarea id={`note-${a.tutorId}`} name="note" maxLength={500} rows={2} defaultValue={a.ownerNote ?? ''} className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/20" />
                    <Button type="submit" variant="outline" size="sm">Save note</Button>
                  </form>
                  {a.status === 'ACCEPTED' ? (
                    <p className="text-xs text-muted-foreground">
                      Placement: {a.ownerConfirmedAt ? 'you confirmed' : 'not confirmed by you'} · {a.tutorConfirmedAt ? 'tutor confirmed' : 'not yet confirmed by tutor'}
                    </p>
                  ) : null}
                  {a.status === 'ACCEPTED' && !a.ownerConfirmedAt ? (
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

export default function OfferApplicantsPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="p-8 text-center text-muted-foreground">Loading applicants…</p>}>
      <Applicants params={params} />
    </Suspense>
  );
}
