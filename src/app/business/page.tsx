import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { getAccount } from '@/lib/account';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

type OfferRow = { id: string; title: string; status: string; subCity: string; postedAt: Date };

async function BusinessHome() {
  const session = await getSession();
  if (!session) redirect('/signin?next=/business');
  const account = (await getAccount(session.telegramId)).business;
  if (!account) redirect('/register/business');

  const { rows: org } = await pool.query<{ id: string }>(
    `SELECT id FROM "Organization" WHERE "telegramUserId" = $1 AND status IN ('ACTIVE','TRIAL','PENDING_APPROVAL') LIMIT 1`,
    [Number(session.telegramId)],
  );
  const offers = org[0]
    ? (await pool.query<OfferRow>(
        `SELECT id, title, status, "subCity", "postedAt" FROM "TutoringOffer"
         WHERE "organizationId" = $1 ORDER BY "postedAt" DESC LIMIT 50`,
        [org[0].id],
      )).rows
    : [];

  const approved = account.status === 'ACTIVE' || account.status === 'TRIAL';

  return (
    <main className="space-y-6">
      <header className="rise space-y-2">
        <p className="text-sm font-medium text-primary">Business</p>
        <h1 className="text-3xl font-semibold tracking-tight">{account.name}</h1>
        <Badge variant={approved ? 'success' : 'warning'}>{approved ? 'Approved' : 'Waiting for approval'}</Badge>
      </header>

      {approved ? (
        <Card><CardContent className="p-5 text-sm text-muted-foreground">Post new offers in the bot with /new for now. Creating offers here is the next step.</CardContent></Card>
      ) : (
        <Card><CardContent className="p-5 text-sm text-muted-foreground">You can post offers once an admin approves your business.</CardContent></Card>
      )}

      <section className="space-y-3">
        <h2 className="font-medium">Your offers</h2>
        {offers.length === 0 ? <p className="text-sm text-muted-foreground">No offers yet.</p> : null}
        <ul className="space-y-3">
          {offers.map((o) => (
            <li key={o.id}>
              <Card className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="truncate font-medium">{o.title}</p>
                  <p className="text-xs text-muted-foreground">{o.subCity} · {new Date(o.postedAt).toLocaleDateString('en-GB')}</p>
                </div>
                <Badge variant={o.status === 'OPEN' ? 'success' : 'secondary'}>{o.status.toLowerCase()}</Badge>
              </Card>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

export default function BusinessPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <BusinessHome />
    </Suspense>
  );
}
