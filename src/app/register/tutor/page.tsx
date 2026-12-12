import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import { saveTutor } from './actions';

const ERRORS: Record<string, string> = {
  area: 'Please choose your sub-city.',
  grades: 'Please choose at least one grade.',
};

async function TutorForm({ error }: { error?: string }) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/register/tutor');

  return (
    <main className="mx-auto max-w-md space-y-6 p-6">
      <h1 className="text-xl font-semibold">Register as a tutor</h1>
      {error && ERRORS[error] ? <p className="text-sm text-red-600">{ERRORS[error]}</p> : null}

      <form action={saveTutor} className="space-y-6">
        <fieldset className="space-y-2">
          <legend className="font-medium">Which sub-city do you teach in?</legend>
          <div className="grid grid-cols-2 gap-2">
            {SUB_CITIES.map((city) => (
              <label key={city} className="flex items-center gap-2 rounded border px-3 py-2 text-sm">
                <input type="radio" name="subCity" value={city} required /> {city}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="font-medium">Which grades do you teach?</legend>
          <div className="grid grid-cols-3 gap-2">
            {GRADES.map((grade) => (
              <label key={grade} className="flex items-center gap-2 rounded border px-2 py-2 text-sm">
                <input type="checkbox" name="grades" value={grade} /> {grade}
              </label>
            ))}
          </div>
        </fieldset>

        <button type="submit" className="w-full rounded-lg bg-black px-4 py-3 text-white">
          Finish registration
        </button>
      </form>
    </main>
  );
}

export default function TutorRegistration({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm">Loading…</p>}>
      <TutorFormWithParams searchParams={searchParams} />
    </Suspense>
  );
}

async function TutorFormWithParams({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <TutorForm error={error} />;
}
