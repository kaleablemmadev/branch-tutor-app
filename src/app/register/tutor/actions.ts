'use server';

import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { registerTutor } from '@/lib/tutor-registration';

export async function saveTutor(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/register/tutor');

  const str = (k: string) => String(formData.get(k) ?? '');
  const result = await registerTutor(Number(session.telegramId), {
    subCity: str('subCity'),
    grades: formData.getAll('grades').map(String),
    seferId: str('seferId'),
    phoneNumber: str('phoneNumber'),
    subjects: str('subjects'),
    gender: str('gender'),
    minSalary: str('minSalary') || 'any',
    proposedSefer: str('proposedSefer'),
    ref: str('ref'),
  });

  if (!result.ok) {
    if (result.error === 'sefer_exists') redirect('/register/tutor?error=sefer_exists');
    redirect(`/register/tutor?error=${result.error}`);
  }
  if (result.sefer === 'matched') redirect('/register/tutor/done?sefer=matched');
  if (result.sefer === 'pending') redirect('/register/tutor/done?sefer=pending');
  redirect('/register/tutor/done');
}
