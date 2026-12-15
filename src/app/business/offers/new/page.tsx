import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, Sparkles } from 'lucide-react';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';
import { getAccount } from '@/lib/account';
import { getApprovedSefers } from '@/lib/sefers';
import OfferForm from './OfferForm';
import { connection } from 'next/server';
import OfferAssist from './OfferAssist';
import { getStrings } from '@/lib/i18n';

// This page reads session cookies and database data during the request.
export const instant = false;

export default async function NewOfferPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await connection();
  const { t } = await getStrings();
  const session = await getSession();
  if (!session) redirect('/signin?next=/business/offers/new');

  const business = (await getAccount(session.telegramId)).business;
  if (!business || !business.permissions.includes('offers:create') || !['ACTIVE', 'TRIAL'].includes(business.status)) redirect('/business');

  const [{ error }, sefers, similarOffers] = await Promise.all([
    searchParams,
    getApprovedSefers(),
    pool.query<{ id: string; title: string; subCity: string; gradeLevel: string; gradeLevels: string[] | null; locationDetail: string | null; monthlySalaryEtb: number | null }>(
      `SELECT id, title, "subCity", "gradeLevel", "gradeLevels", "locationDetail", "monthlySalaryEtb"
       FROM "TutoringOffer" WHERE "organizationId" = $1 AND status = 'OPEN'
       ORDER BY "postedAt" DESC LIMIT 40`,
      [business.organizationId],
    ),
  ]);

  return (
    <main className="wide mx-auto max-w-5xl space-y-7">
      <Link href="/business" className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to business
      </Link>
      <header className="rise max-w-2xl space-y-3">
        <div className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground">
          <Sparkles className="h-3.5 w-3.5" /> New opportunity
        </div>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t.offerCreateTitle}</h1>
        <p className="text-base leading-7 text-muted-foreground">Give great tutors the details they need to picture the opportunity. Your offer will be saved to the same system used by the Telegram bot.</p>
      </header>
      <OfferAssist />
      <OfferForm sefers={sefers} error={error} similarOffers={similarOffers.rows} t={t} />
    </main>
  );
}
