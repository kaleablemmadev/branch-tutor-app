'use server';

import { redirect } from 'next/navigation';
import { parseExternalApplicant, submitExternalApplicant } from '@/lib/external-applicant';

export async function submitExternalTutorApplication(formData: FormData) {
  const token = String(formData.get('token') ?? '').trim();
  const input = parseExternalApplicant(
    {
      token,
      fullName: formData.get('fullName'),
      phoneNumber: formData.get('phoneNumber'),
      subCity: formData.get('subCity'),
      subjects: formData.get('subjects'),
      gender: formData.get('gender'),
      experience: formData.get('experience'),
      message: formData.get('message'),
      consent: formData.get('consent'),
    },
    formData.getAll('grades').map(String),
  );
  const result = await submitExternalApplicant(input);
  if (result.ok) redirect('/apply/complete');
  if (result.reason === 'token') redirect('/apply/invalid');
  if (result.reason === 'duplicate') redirect(`/apply/${token}?error=duplicate`);
  redirect(`/apply/${token}?error=invalid`);
}
