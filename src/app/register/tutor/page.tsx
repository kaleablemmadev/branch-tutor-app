import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';

async function TutorForm() {
  const session = await getSession();
  if (!session) redirect('/signin?next=/register/tutor');

  return (
    <main className="mx-auto max-w-md space-y-6 p-6">
      <h1 className="text-xl font-semibold">Register as a tutor</h1>
      <p className="text-sm text-gray-600">You are signed in. Saving your registration is coming next.</p>

      <fieldset className="space-y-2">
        <legend className="font-medium">Which sub-city do you teach in?</legend>
        <div className="grid grid-cols-2 gap-2">
          {SUB_CITIES.map((city) => (
            <label key={city} className="flex items-center gap-2 rounded border px-3 py-2 text-sm">
              <input type="radio" name="subCity" value={city} disabled /> {city}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="font-medium">Which grades do you teach?</legend>
        <div className="grid grid-cols-3 gap-2">
          {GRADES.map((grade) => (
            <label key={grade} className="flex items-center gap-2 rounded border px-2 py-2 text-sm">
              <input type="checkbox" name="grades" value={grade} disabled /> {grade}
            </label>
          ))}
        </div>
      </fieldset>

      <button disabled className="w-full rounded-lg bg-gray-300 px-4 py-3 text-white">
        Finish registration (coming soon)
      </button>
    </main>
  );
}

export default function TutorRegistration() {
  return (
    <Suspense fallback={<p className="p-6 text-sm">Loading…</p>}>
      <TutorForm />
    </Suspense>
  );
}
