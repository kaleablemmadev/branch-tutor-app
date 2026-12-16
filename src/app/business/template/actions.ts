'use server';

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
  const access = await getBusinessAccess(session.telegramId);
  if (!access?.permissions.includes('offers:edit')) redirect('/business/template?error=permission');

  const template = String(formData.get('template') ?? '').trim();
  if (template.length < 20 || template.length > 4000) redirect('/business/template?error=length');
  const unknown = validateOfferTemplate(template);
  if (unknown.length) redirect(`/business/template?error=placeholder&bad=${encodeURIComponent(unknown.join(','))}`);

  await pool.query(
    `UPDATE "Organization" SET "postTemplate" = $2 WHERE id = $1`,
    [access.organizationId, template],
  );
  await pool.query(
    `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
     SELECT s."auditRef", 'AGENCY', 'TEMPLATE_UPDATED', 'ORGANIZATION', $2::uuid
     FROM "TelegramSubscriber" s WHERE s."telegramId" = $1`,
    [Number(session.telegramId), access.organizationId],
  );
  revalidatePath('/business/template');
  redirect('/business/template?saved=1');
}
