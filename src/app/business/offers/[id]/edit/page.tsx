import { connection } from 'next/server';
import { Suspense } from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { getBusinessAccess } from '@/lib/business-access';
import EditOfferForm, { type EditableOffer } from './EditOfferForm';

async function EditOfferContent({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  await connection();
  const session = await getSession();
  if (!session) redirect('/signin?next=/business');
  const { id } = await params;
  const { error } = await searchParams;
  const access = await getBusinessAccess(session.telegramId);
  if (!access?.permissions.includes('offers:edit')) notFound();
  const { rows } = await pool.query<EditableOffer>(
    `SELECT t.id, t.title, t."gradeLevels", t.subjects,
            COALESCE(t."locationDetail", '') AS "locationDetail",
            t."sessionsPerWeek", COALESCE(t."sessionHours", 2)::float8 AS "sessionHours",
            t."salaryUnit", COALESCE(t."salaryAmountEtb", t."monthlySalaryEtb") AS "salaryAmountEtb",
            t."preferredTutorGender", t.requirements
     FROM "TutoringOffer" t
     JOIN "Organization" o ON o.id = t."organizationId"
     WHERE t.id = $1 AND o.id = $2
     LIMIT 1`,
    [id, access.organizationId],
  );
  if (!rows[0]) notFound();

  return (
    <main className="wide max-w-3xl space-y-6 pb-16">
      <div className="space-y-2">
        <Link href={`/business/offers/${id}`} className="text-sm text-muted-foreground hover:text-foreground">← Back to applicants</Link>
        <h1 className="text-3xl font-semibold tracking-tight">Edit offer</h1>
        <p className="text-sm text-muted-foreground">Update the details tutors see before applying.</p>
      </div>
      <EditOfferForm offer={rows[0]} error={error} />
    </main>
  );
}

export default function EditOfferPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  return <Suspense fallback={<p className="p-8 text-sm text-muted-foreground">Loading offer…</p>}><EditOfferContent params={params} searchParams={searchParams} /></Suspense>;
}
