import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { confirmPlacementTutor } from '../actions-features';
import { withdrawApplication } from './actions';
import { getStrings } from '@/lib/i18n';

async function MyApplications() {
  const { t } = await getStrings();
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor/applications');
  const { rows } = await pool.query<{
    offerId: string; title: string; subCity: string; status: string; appliedAt: Date; decidedAt: Date | null; ownerNote: string | null; tutorConfirmedAt: Date | null; ownerConfirmedAt: Date | null;
  }>(
    `SELECT t.id AS "offerId", t.title, t."subCity", a.status, a."appliedAt", a."decidedAt", a."ownerNote",
            p."tutorConfirmedAt", p."ownerConfirmedAt"
     FROM "OfferApplication" a
     JOIN "TelegramSubscriber" s ON s.id = a."subscriberId"
     JOIN "TutoringOffer" t ON t.id = a."offerId"
     LEFT JOIN "PlacementOutcome" p ON p."subscriberId" = s.id AND p."offerId" = a."offerId"
     WHERE s."telegramId" = $1
     ORDER BY a."appliedAt" DESC`,
    [Number(session.telegramId)],
  );

  return (
    <main className="wide space-y-6 pb-16">
      <Link href="/tutor" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground"><ArrowLeft className="h-4 w-4" /> {t.backToOffers}</Link>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{t.applicationsTitle}</h1>
        <p className="text-sm text-muted-foreground">{t.applicationsSub}</p>
      </div>
      {rows.length === 0 ? (
        <Card><CardContent className="p-8 text-center text-muted-foreground">{t.noApplications}</CardContent></Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {rows.map((r) => (
            <li key={r.offerId}>
              <Card>
                <CardContent className="space-y-3 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Link href={`/tutor/offers/${r.offerId}`} className="font-semibold underline-offset-4 hover:underline">{r.title}</Link>
                      <p className="text-xs text-muted-foreground">{r.subCity} · submitted {new Date(r.appliedAt).toLocaleDateString('en-GB')}{r.decidedAt ? ` · ${r.status.toLowerCase()} ${new Date(r.decidedAt).toLocaleDateString('en-GB')}` : ''}</p>
                    </div>
                    <Badge variant={r.status === 'ACCEPTED' ? 'success' : r.status === 'REJECTED' || r.status === 'WITHDRAWN' ? 'secondary' : 'warning'}>{r.status.toLowerCase()}</Badge>
                  </div>
                  {r.status === 'PENDING' ? <form action={withdrawApplication} className="border-t pt-3"><input type="hidden" name="offerId" value={r.offerId} /><Button type="submit" size="sm" variant="outline">Withdraw application</Button></form> : null}
                  {r.ownerNote ? <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">Note from the business: {r.ownerNote}</p> : null}
                  {r.status === 'ACCEPTED' ? (
                    r.tutorConfirmedAt ? (
                      <p className="text-sm text-muted-foreground">You confirmed this placement{r.ownerConfirmedAt ? ' and the business confirmed too.' : '. Waiting for the business to confirm.'}</p>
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

export default function MyApplicationsPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <MyApplications />
    </Suspense>
  );
}
