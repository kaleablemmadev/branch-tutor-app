'use server';

import { saveOfferTemplate as saveTemplateRecord } from '@/lib/business-tools';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { getBusinessAccess } from '@/lib/business-access';
import { validateOfferTemplate } from '@/lib/offer-template';

// Saves the business's posting template, the same field the bot's /template command edits.
export async function saveOfferTemplate(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/business/template');
  const result = await saveTemplateRecord(Number(session.telegramId), String(formData.get('template') ?? ''));
  if (!result.ok) {
    if (result.error === 'placeholder') redirect(`/business/template?error=placeholder&bad=${encodeURIComponent((result.bad ?? []).join(','))}`);
    redirect(`/business/template?error=${result.error}`);
  }
  revalidatePath('/business/template');
  redirect('/business/template?saved=1');
}
