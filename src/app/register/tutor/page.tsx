import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import { saveTutor } from './actions';
import { getAccount } from '@/lib/account';
import { getApprovedSefers } from '@/lib/sefers';
import { Button } from '@/components/ui/button';
import TutorFields from './TutorFields';
import { SALARY_VALUES } from '@/lib/tutor-rules';

const ERRORS: Record<string, string> = {
  area: 'Please choose your sub-city.',
  grades: 'Please choose at least one grade.',
  sefer_name: 'A proposed sefer needs at least 2 characters.',
  phone: 'Please enter a valid phone number, for example 0911 234 567.',
  subjects: 'Please enter up to 12 subjects, each 60 characters or fewer.',
  salary: 'Please choose a salary from the list.',
  sefer_exists: 'A sefer with that name already exists. Choose it from the list above.',
};

async function TutorForm({ error, ref }: { error?: string; ref?: string }) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/register/tutor');
  const current = (await getAccount(session.telegramId)).tutor;
  const sefers = await getApprovedSefers();

  return (
    <main className="space-y-8">
      <header className="rise space-y-2">
        <p className="text-sm font-medium text-primary">Tutor</p>
        <h1 className="text-3xl font-semibold tracking-tight">{current ? 'Your tutor details' : 'Register as a tutor'}</h1>
        <p className="text-muted-foreground">
          {current ? 'Change anything below and save.' : 'Two quick choices. You can change them any time.'}
        </p>
        {error && ERRORS[error] ? <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{ERRORS[error]}</p> : null}
      </header>

      <form action={saveTutor} className="space-y-8">
        {ref ? <input type="hidden" name="ref" value={ref} /> : null}
        <TutorFields
          subCities={SUB_CITIES}
          grades={GRADES}
          sefers={sefers}
          current={current ? { subCity: current.subCity, grades: current.grades, seferId: current.seferId, pendingSefer: current.pendingSefer, subjects: current.subjects ?? [], gender: current.gender, minSalaryEtb: current.minSalaryEtb ?? null, phoneNumber: current.phoneNumber } : null}
          salaries={SALARY_VALUES}
        />

        <Button type="submit" size="lg" className="w-full">
          {current ? 'Save changes' : 'Finish registration'}
        </Button>
      </form>
    </main>
  );
}

export default function TutorRegistration({ searchParams }: { searchParams: Promise<{ error?: string; ref?: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <TutorFormWithParams searchParams={searchParams} />
    </Suspense>
  );
}

async function TutorFormWithParams({ searchParams }: { searchParams: Promise<{ error?: string; ref?: string }> }) {
  const { error, ref } = await searchParams;
  const safeRef = ref && /^T[0-9A-Z]{4,12}$/.test(ref) ? ref : undefined;
  return <TutorForm error={error} ref={safeRef} />;
}
