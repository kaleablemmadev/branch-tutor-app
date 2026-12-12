import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import { saveTutor } from './actions';
import { getApprovedSefers } from '@/lib/sefers';
import { getAccount } from '@/lib/account';

const ERRORS: Record<string, string> = {
  area: 'Please choose your sub-city.',
  grades: 'Please choose at least one grade.',
  sefer_name: 'A proposed sefer needs at least 2 characters.',
  sefer_exists: 'A sefer with that name already exists. Choose it from the list above.',
};

async function TutorForm({ error }: { error?: string }) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/register/tutor');
  const current = (await getAccount(session.telegramId)).tutor;
  const sefers = await getApprovedSefers();

  return (
    <main className="mx-auto max-w-md space-y-6 p-6">
      <h1 className="text-xl font-semibold">{current ? 'Your tutor details' : 'Register as a tutor'}</h1>
      {current ? <p className="text-sm text-gray-600">You are already registered. Change anything below and save.</p> : null}
      {error && ERRORS[error] ? <p className="text-sm text-red-600">{ERRORS[error]}</p> : null}

      <form action={saveTutor} className="space-y-6">
        <fieldset className="space-y-2">
          <legend className="font-medium">Which sub-city do you teach in?</legend>
          <div className="grid grid-cols-2 gap-2">
            {SUB_CITIES.map((city) => (
              <label key={city} className="flex items-center gap-2 rounded border px-3 py-2 text-sm">
                <input type="radio" name="subCity" value={city} required defaultChecked={current?.subCity === city} /> {city}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="font-medium">Which grades do you teach?</legend>
          <div className="grid grid-cols-3 gap-2">
            {GRADES.map((grade) => (
              <label key={grade} className="flex items-center gap-2 rounded border px-2 py-2 text-sm">
                <input type="checkbox" name="grades" value={grade} defaultChecked={current?.grades.includes(grade)} /> {grade}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="font-medium">Your sefer (optional)</legend>
          <p className="text-xs text-gray-500">Used to order offers near you. It does not limit which offers you see.</p>
          {current?.pendingSefer ? <p className="text-xs text-gray-600">Waiting for approval: {current.pendingSefer}</p> : null}
          <select name="seferId" defaultValue={current?.seferId ?? ''} className="w-full rounded border px-3 py-2 text-sm">
            <option value="">No sefer</option>
            {[...new Set(sefers.map((s) => s.subCity))].map((city) => (
              <optgroup key={city} label={city}>
                {sefers.filter((s) => s.subCity === city).map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </fieldset>

        <div className="space-y-2">
          <label className="font-medium" htmlFor="proposedSefer">Sefer not listed?</label>
          <input id="proposedSefer" name="proposedSefer" maxLength={40} placeholder="Type its name" className="w-full rounded border px-3 py-2 text-sm" />
          <p className="text-xs text-gray-500">An admin must approve it before it is used. Choose the sub-city above.</p>
        </div>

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
