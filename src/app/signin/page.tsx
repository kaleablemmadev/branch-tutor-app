import { Suspense } from 'react';
import SignInClient from './SignInClient';

async function NextFromParams({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  // Only allow in-app redirects.
  const safeNext = next && next.startsWith('/') && !next.startsWith('//') ? next : '/tutor';
  return <SignInClient next={safeNext} />;
}

export default function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm">Loading…</p>}>
      <NextFromParams searchParams={searchParams} />
    </Suspense>
  );
}
