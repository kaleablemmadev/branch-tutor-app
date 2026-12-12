import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { getAccount } from '@/lib/account';
import { saveBusiness } from './actions';
import BusinessFields from './BusinessFields';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Clock, CheckCircle2 } from 'lucide-react';

const ERRORS: Record<string, string> = {
  name: 'Please type a business name between 2 and 100 characters.',
  destination: 'Please choose where you will post.',
  owner: 'Please enter a valid Telegram username, for example @your_username.',
  group: 'Please enter a valid group username, for example @mytutors.',
  channel: 'Please enter a valid channel username, for example @mytutorsnews.',
};

async function BusinessRegistration({ error }: { error?: string }) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/register/business');

  const account = (await getAccount(session.telegramId)).business;

  if (account) {
    const pending = account.status === 'PENDING_APPROVAL';
    return (
      <main className="space-y-6">
        <header className="rise space-y-2">
          <p className="text-sm font-medium text-primary">Business</p>
          <h1 className="text-3xl font-semibold tracking-tight">{account.name}</h1>
          <Badge variant={pending ? 'warning' : 'success'} className="gap-1">
            {pending ? <Clock className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
            {pending ? 'Waiting for approval' : account.status === 'TRIAL' ? 'Free trial' : 'Approved'}
          </Badge>
        </header>
        <Card>
          <CardContent className="p-5 text-sm text-muted-foreground">
            {pending
              ? 'An admin is reviewing your business. You can post offers once it is approved. We will message you on Telegram.'
              : (
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <span>Your business is active. Post offers and manage applicants right here in the app.</span>
                  <Button asChild size="lg" className="shrink-0"><Link href="/business/offers/new">Create an offer</Link></Button>
                </div>
              )}
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="space-y-8">
      <header className="rise space-y-2">
        <p className="text-sm font-medium text-primary">Business</p>
        <h1 className="text-3xl font-semibold tracking-tight">Register your business</h1>
        <p className="text-muted-foreground">Takes about two minutes. An admin approves it before you can post.</p>
        {error && ERRORS[error] ? <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{ERRORS[error]}</p> : null}
      </header>
      <form action={saveBusiness} className="space-y-8">
        <BusinessFields />
        <Button type="submit" size="lg" className="w-full">Continue</Button>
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
