import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { getTutorProfile } from '@/lib/tutors';

async function TutorHome() {
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor');

  const profile = await getTutorProfile(Number(session.telegramId));
  if (!profile) redirect('/register/tutor');

  return (
    <main className="mx-auto max-w-md space-y-6 p-6">
      <h1 className="text-xl font-semibold">Branch Tutor</h1>

      <section className="space-y-1 rounded-lg border p-4 text-sm">
        <p><span className="text-gray-500">Area:</span> {profile.subCity}</p>
        <p><span className="text-gray-500">Sefer:</span> {profile.seferName ?? 'Not set'}</p>
        {profile.pendingSefer ? <p><span className="text-gray-500">Waiting for approval:</span> {profile.pendingSefer}</p> : null}
        <p><span className="text-gray-500">Grades:</span> {profile.grades.join(', ') || 'None'}</p>
        <p><span className="text-gray-500">Subjects:</span> {profile.subjects.join(', ') || 'Any'}</p>
        <p><span className="text-gray-500">Gender:</span> {profile.gender ?? 'Not set'}</p>
        <p><span className="text-gray-500">Alerts:</span> {profile.status === 'ACTIVE' ? 'On' : profile.status.toLowerCase()}</p>
      </section>

      <nav className="grid gap-2">
        <Link className="rounded-lg bg-black px-4 py-3 text-center text-white" href="/tutor/search">Search open offers</Link>
        <Link className="rounded-lg border px-4 py-3 text-center" href="/register/tutor">Change area or grades</Link>
      </nav>
    </main>
  );
}

export default function TutorPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm">Loading…</p>}>
      <TutorHome />
    </Suspense>
  );
}
