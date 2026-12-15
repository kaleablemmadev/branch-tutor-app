import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, Bookmark, MapPin, Wallet } from 'lucide-react';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

type SavedOfferRow = {
  id: string;
  title: string;
  subCity: string;
  salaryUnit: string;
  salaryAmountEtb: number;
  monthlySalaryEtb: number;
  gradeLevels: string[];
  subjects: string[];
  savedAt: Date;
  status: string;
};

async function SavedOffersContent() {
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor/saved');

  const { rows } = await pool.query<SavedOfferRow>(
    `SELECT t.id, t.title, t."subCity", t."salaryUnit", t."salaryAmountEtb",
            t."monthlySalaryEtb", t."gradeLevels", t.subjects, f."createdAt" AS "savedAt", t.status
     FROM "SavedOffer" f
     JOIN "TelegramSubscriber" s ON s.id = f."subscriberId"
     JOIN "TutoringOffer" t ON t.id = f."offerId"
     WHERE s."telegramId" = $1
     ORDER BY f."createdAt" DESC`,
    [Number(session.telegramId)],
  );

  return (
    <main className="wide space-y-6 pb-16">
      <Link href="/tutor" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Back to offers</Link>
      <header className="space-y-1">
        <h1 className="flex items-center gap-2 text-3xl font-semibold tracking-tight"><Bookmark className="h-7 w-7" /> Saved offers</h1>
        <p className="text-sm text-muted-foreground">Offers you bookmarked to review later.</p>
      </header>
      {rows.length === 0 ? (
        <Card><CardContent className="p-8 text-center">
          <p className="font-medium">No saved offers yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Save an offer from the offer list and it will appear here.</p>
          <Link href="/tutor" className="mt-4 inline-block text-sm font-medium text-primary underline-offset-4 hover:underline">Browse offers</Link>
        </CardContent></Card>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {rows.map((offer) => (
            <li key={offer.id}>
              <Card className="h-full">
                <CardContent className="space-y-3 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <Link href={`/tutor/offers/${offer.id}`} className="font-semibold underline-offset-4 hover:underline">{offer.title}</Link>
                    <Badge variant={offer.status === 'OPEN' ? 'success' : 'secondary'}>{offer.status.toLowerCase()}</Badge>
                  </div>
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><MapPin className="h-4 w-4" /> {offer.subCity}</p>
                  <p className="flex items-center gap-1.5 text-sm font-medium text-primary"><Wallet className="h-4 w-4" /> {offer.salaryAmountEtb.toLocaleString()} ETB / {offer.salaryUnit === 'HOUR' ? 'hour' : 'month'}</p>
                  <p className="text-xs text-muted-foreground">{offer.gradeLevels.join(', ')} · {offer.subjects.join(', ')}</p>
                  <p className="text-xs text-muted-foreground">Saved {new Date(offer.savedAt).toLocaleDateString('en-GB')}</p>
                  <Link href={`/tutor/offers/${offer.id}`} className="inline-block text-sm font-medium text-primary underline-offset-4 hover:underline">View offer</Link>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}


export default function SavedOffersPage() {
  return (
    <Suspense fallback={<main className="wide p-6 text-sm text-muted-foreground">Loading…</main>}>
      <SavedOffersContent />
    </Suspense>
  );
}
