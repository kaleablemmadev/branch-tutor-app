'use server';

import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { getAccount } from '@/lib/account';
import { registerBusiness } from '@/lib/business-signup';
import type { ChatFailure } from '@/lib/business-chat-verify';

function failureParam(failures: ChatFailure[]): string {
  return encodeURIComponent(failures.map((f) => [f.kind, f.reason, f.detail ?? ''].join(':')).join('|'));
}

// Collects the business details, then hands the chat check to the bot, which confirms ownership
// with the setup code and then sends the business for admin approval.
export async function saveBusiness(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/register/business');

  const account = await getAccount(session.telegramId);
  if (account.business) redirect('/register/business');

  const result = await registerBusiness(Number(session.telegramId), {
    name: String(formData.get('name') ?? ''),
    destination: String(formData.get('destination') ?? ''),
    ownerUsername: String(formData.get('ownerUsername') ?? ''),
    groupUsername: String(formData.get('groupUsername') ?? ''),
    channelUsername: String(formData.get('channelUsername') ?? ''),
  });
  if (!result.ok) redirect(`/register/business?error=${result.error}`);
  if (result.failures.length) redirect(`/register/business/done?r=${failureParam(result.failures)}`);
  redirect('/register/business/done');
}
