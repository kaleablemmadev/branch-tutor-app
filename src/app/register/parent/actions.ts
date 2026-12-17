'use server';

import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { registerParentRequest } from '@/lib/parent-signup';

// Saves a parent request the same way the bot does: one ParentRequest per child grade.
export async function saveParentRequest(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/register/parent');

  const result = await registerParentRequest(Number(session.telegramId), {
    contact: String(formData.get('contact') ?? ''),
    childName: String(formData.get('childName') ?? ''),
    childId: String(formData.get('childId') ?? ''),
    grades: formData.getAll('grades').map(String),
    subCity: String(formData.get('subCity') ?? ''),
    sessionsPerWeek: Number(formData.get('sessionsPerWeek')),
    budgetEtb: String(formData.get('budgetEtb') ?? ''),
    preferredTutorGender: String(formData.get('preferredTutorGender') ?? 'ANY'),
    locationDetail: String(formData.get('locationDetail') ?? ''),
    weakSubjects: String(formData.get('weakSubjects') ?? ''),
    notes: String(formData.get('notes') ?? ''),
  });
  if (!result.ok) redirect(`/register/parent?error=${result.error}`);
  redirect('/register/parent/done');
}
