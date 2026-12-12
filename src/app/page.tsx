import { Suspense } from 'react';
import Link from 'next/link';
import { getSession } from '@/lib/session';
import { getAccount } from '@/lib/account';

async function Dashboard() {
  const session = await getSession();

  if (!session) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6">
        <h1 className="text-2xl font-semibold">Branch Tutor</h1>
        <p className="text-sm text-gray-600">Who are you?</p>
        <Link className="rounded-lg bg-black px-4 py-3 text-center text-white" href="/register/tutor">I am a tutor</Link>
        <Link className="rounded-lg border px-4 py-3 text-center" href="/register/business">I am a tutoring business</Link>
        <Link className="rounded-lg border px-4 py-3 text-center" href="/register/parent">I am a parent</Link>
        <Link className="text-center text-sm underline" href="/signin">Already registered? Sign in</Link>
      </main>
    );
  }

  const account = await getAccount(session.telegramId);
  const nothing = !account.tutor && !account.business && !account.isParent;

  return (
    <main className="mx-auto max-w-md space-y-5 p-6">
      <h1 className="text-2xl font-semibold">Branch Tutor</h1>

      {account.tutor ? (
        <section className="space-y-2 rounded-lg border p-4">
          <h2 className="font-medium">Tutor</h2>
          <p className="text-sm">Sub-city: {account.tutor.subCity}</p>
          <p className="text-sm">Grades: {account.tutor.grades.length ? account.tutor.grades.join(', ') : 'none yet'}</p>
          <p className="text-sm text-gray-600">Status: {account.tutor.status}</p>
          <Link className="text-sm underline" href="/register/tutor">Change my area or grades</Link>
        </section>
      ) : (
        <Link className="rounded-lg bg-black px-4 py-3 text-center text-white" href="/register/tutor">Register as a tutor</Link>
      )}

      {account.business ? (
        <section className="space-y-2 rounded-lg border p-4">
          <h2 className="font-medium">Business</h2>
          <p className="text-sm">{account.business.name}</p>
          <p className="text-sm text-gray-600">Status: {account.business.status === 'PENDING_APPROVAL' ? 'waiting for approval' : account.business.status.toLowerCase()}</p>
        </section>
      ) : null}

      {account.isParent ? (
        <section className="rounded-lg border p-4">
          <h2 className="font-medium">Parent</h2>
          <p className="text-sm text-gray-600">You have a parent account. Requests are coming soon in the app.</p>
        </section>
      ) : null}

      {nothing ? <p className="text-sm text-gray-600">No account found for this Telegram user yet.</p> : null}

      <form action="/api/auth/logout" method="post">
        <button type="submit" className="text-sm underline">Sign out</button>
      </form>
    </main>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<p className="p-6 text-sm">Loading…</p>}>
      <Dashboard />
    </Suspense>
  );
}
