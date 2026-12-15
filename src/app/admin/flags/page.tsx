import { Suspense } from 'react';
import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { Card, CardContent } from '@/components/ui/card';

type Flag = { id: string; title: string; subCity: string; salaryAmountEtb: number | null; salaryUnit: string | null; postedAt: Date; reason: string };

async function FlagsContent() {
  await connection();
  const session = await getSession();
  const adminId = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);
  if (!session || !adminId || Number(session.telegramId) !== adminId) notFound();

  // Rule-based flags only. The admin decides; nothing is changed automatically.
  const { rows: pay } = await pool.query<Flag>(
    `WITH med AS (
       SELECT "subCity", "salaryUnit", percentile_cont(0.5) WITHIN GROUP (ORDER BY "salaryAmountEtb")::float8 AS median, count(*)::int AS n
       FROM "TutoringOffer" WHERE "salaryAmountEtb" > 0 AND "postedAt" > now() - interval '180 days'
       GROUP BY "subCity", "salaryUnit" HAVING count(*) >= 5)
     SELECT o.id, o.title, o."subCity", o."salaryAmountEtb", o."salaryUnit", o."postedAt",
            CASE WHEN o."salaryAmountEtb" > m.median * 2 THEN 'Pay is more than double the typical pay here'
                 ELSE 'Pay is less than half the typical pay here' END AS reason
     FROM "TutoringOffer" o JOIN med m ON m."subCity" = o."subCity" AND m."salaryUnit" = o."salaryUnit"
     WHERE o.status = 'OPEN' AND (o."salaryAmountEtb" > m.median * 2 OR o."salaryAmountEtb" < m.median * 0.5)
     ORDER BY o."postedAt" DESC LIMIT 100`,
  );
  const { rows: dupes } = await pool.query<Flag>(
    `SELECT min(id) AS id, title, "subCity", NULL::int AS "salaryAmountEtb", NULL::text AS "salaryUnit", max("postedAt") AS "postedAt",
            count(*)::int || ' offers with the same title in this sub-city in 3 days' AS reason
     FROM "TutoringOffer" WHERE "postedAt" > now() - interval '3 days'
     GROUP BY title, "subCity" HAVING count(*) > 1 LIMIT 50`,
  );

  // Same phone number on more than one tutor profile.
  const { rows: phones } = await pool.query<Flag>(
    `SELECT min(id) AS id, '"' || count(*)::int || ' tutor profiles share one phone number' AS title, '' AS "subCity",
            NULL::int AS "salaryAmountEtb", NULL::text AS "salaryUnit", max("createdAt") AS "postedAt",
            'Same phone number on several tutor profiles' AS reason
     FROM "TelegramSubscriber" WHERE "phoneNumber" IS NOT NULL
     GROUP BY "phoneNumber" HAVING count(*) > 1 LIMIT 50`,
  );

  const section = (heading: string, list: Flag[]) => (
    <section className="space-y-3">
      <h2 className="font-semibold">{heading} ({list.length})</h2>
      {list.length === 0 ? <p className="text-sm text-muted-foreground">Nothing flagged.</p> : null}
      {list.map((f, i) => (
        <Card key={`${f.id}-${i}`}><CardContent className="space-y-1 p-4">
          <p className="font-medium">{f.title} <span className="text-xs text-muted-foreground">· {f.subCity}</span></p>
          <p className="text-sm">{f.reason}{f.salaryAmountEtb ? ` (${f.salaryAmountEtb} ETB ${f.salaryUnit?.toLowerCase() ?? ''})` : ''}</p>
          <p className="text-xs text-muted-foreground">Posted {new Date(f.postedAt).toLocaleString('en-GB')}</p>
        </CardContent></Card>
      ))}
    </section>
  );

  return (
    <main className="mx-auto max-w-3xl space-y-8 px-4 py-8">
      <h1 className="text-2xl font-semibold">Flagged offers</h1>
      <p className="text-sm text-muted-foreground">These are rule-based flags to review. Nothing is changed automatically.</p>
      {section('Unusual pay', pay)}
      {section('Possible duplicates', dupes)}
      {section('Shared phone numbers', phones)}
    </main>
  );
}

export default function AdminFlagsPage() {
  return <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}><FlagsContent /></Suspense>;
}
