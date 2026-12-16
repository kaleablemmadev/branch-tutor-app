import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { getAccount } from '@/lib/account';
import { saveBusiness } from './actions';
import BusinessFields from './BusinessFields';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { getStrings } from '@/lib/i18n';

const ERRORS: Record<string, string> = {
  name: 'Please type a business name between 2 and 100 characters.',
  destination: 'Please choose where you will post.',
  owner: 'Please enter a valid Telegram username, for example @your_username.',
  group: 'Please enter a valid group username, for example @mytutors.',
  channel: 'Please enter a valid channel username, for example @mytutorsnews.',
};

async function BusinessRegistration({ error }: { error?: string }) {
  const { t } = await getStrings();
  const session = await getSession();
  if (!session) redirect('/signin?next=/register/business');

  const account = (await getAccount(session.telegramId)).business;

  // Already registered: go straight to the business home (it shows pending or active state).
  if (account) redirect('/business');

  return (
    <main className="space-y-8">
      <header className="rise space-y-2">
        <p className="text-sm font-medium text-primary">Business</p>
        <h1 className="text-3xl font-semibold tracking-tight">{t.regTitle}</h1>
        <p className="text-muted-foreground">{t.regIntro}</p>
        {error && ERRORS[error] ? <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{ERRORS[error]}</p> : null}
      </header>
      <form action={saveBusiness} className="space-y-8">
        <BusinessFields />
        <Button type="submit" size="lg" className="w-full">{t.regContinue}</Button>
      </form>
    </main>
  );
}

export default function BusinessPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <BusinessWithParams searchParams={searchParams} />
    </Suspense>
  );
}

async function BusinessWithParams({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <BusinessRegistration error={error} />;
}
