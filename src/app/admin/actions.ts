'use server';

import { notFound } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { validateOfferTemplate } from '@/lib/offer-template';

// Admin-only actions. Every action checks the admin account again.
async function requireAdmin() {
  const session = await getSession();
  const adminId = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);
  if (!session || !adminId || Number(session.telegramId) !== adminId) notFound();
}

export async function setBusinessVerified(formData: FormData) {
  await requireAdmin();
  const orgId = String(formData.get('orgId') ?? '');
  const verify = String(formData.get('verify') ?? '') === '1';
  const { rows } = await pool.query<{ auditRef: string | null; name: string }>(
    `UPDATE "Organization" SET "verifiedAt" = $2 WHERE id = $1 AND status IN ('ACTIVE', 'TRIAL')
     RETURNING "auditRef"::text AS "auditRef", name`,
    [orgId, verify ? new Date() : null],
  );
  if (rows[0]) await recordAdminAudit(verify ? 'BUSINESS_VERIFIED' : 'BUSINESS_VERIFICATION_REMOVED', 'ORGANIZATION', rows[0].auditRef, { organizationId: orgId, name: rows[0].name });
  revalidatePath('/admin');
}

export async function setReportStatus(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get('id') ?? '');
  const status = String(formData.get('status') ?? '');
  if (status !== 'REVIEWED' && status !== 'DISMISSED') return;
  const { rows } = await pool.query<{ offerId: string | null; organizationId: string | null }>(
    `UPDATE "Report" SET status = $2 WHERE id = $1 AND status = 'OPEN'
     RETURNING "offerId", "organizationId"`,
    [id, status],
  );
  if (rows[0]) await recordAdminAudit(status === 'REVIEWED' ? 'REPORT_REVIEWED' : 'REPORT_DISMISSED', 'REPORT', null, { reportId: id, offerId: rows[0].offerId, organizationId: rows[0].organizationId });
  revalidatePath('/admin');
}

async function recordAdminAudit(action: string, entityType: string, entityRef: string | null, metadata: Record<string, unknown> = {}) {
  const session = await getSession();
  if (!session) notFound();
  const { rows } = await pool.query<{ auditRef: string }>(
    `SELECT "auditRef"::text AS "auditRef" FROM "TelegramSubscriber" WHERE "telegramId" = $1`,
    [Number(session.telegramId)],
  );
  if (!rows[0]) throw new Error('Admin audit identity was not found.');
  await pool.query(
    `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef", metadata)
     VALUES ($1::uuid, 'ADMIN', $2, $3, $4::uuid, $5::jsonb)`,
    [rows[0].auditRef, action, entityType, entityRef, JSON.stringify(metadata)],
  );
}

async function callTelegram(method: string, payload: Record<string, unknown>) {
  const token = process.env.BOT_TOKEN ?? process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.error(`Telegram ${method} skipped: neither BOT_TOKEN nor TELEGRAM_BOT_TOKEN is configured.`);
    return false;
  }
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store',
    });
    if (!response.ok) {
      console.error(`Telegram ${method} failed with status ${response.status}.`);
      return false;
    }
    const result = await response.json().catch(() => null) as { ok?: boolean } | null;
    return response.ok && result?.ok === true;
  } catch (error) {
    console.error(`Telegram ${method} failed:`, error);
    return false;
  }
}

export async function rejectBusinessLeaveRequest(formData: FormData) {
  await requireAdmin();
  const requestId = String(formData.get('requestId') ?? '').trim();
  if (!requestId) return;

  const client = await pool.connect();
  let decision: { organizationId: string; telegramUserId: string | null; auditRef: string } | undefined;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ organizationId: string; telegramUserId: string | null; auditRef: string }>(
      `UPDATE "LeaveRequest" r SET status = 'REJECTED', "decidedAt" = now()
       FROM "Organization" o
       WHERE r.id = $1 AND r.status = 'PENDING' AND o.id = r."organizationId"
       RETURNING r."organizationId", o."telegramUserId"::text AS "telegramUserId", o."auditRef"::text AS "auditRef"`,
      [requestId],
    );
    decision = rows[0];
    if (decision) {
      await client.query(
        `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
         VALUES ($1::uuid, 'AGENCY', 'LEAVE_REQUEST_REJECTED', 'ORGANIZATION', $2::uuid)`,
        [decision.auditRef, decision.organizationId],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  if (!decision) return;
  if (decision.telegramUserId) {
    const sent = await callTelegram('sendMessage', {
      chat_id: Number(decision.telegramUserId),
      text: 'Your leave request was not approved yet. Please contact NextTutor so we can settle your account.',
    });
    if (!sent) console.error('Leave rejection was saved, but the Telegram notification could not be delivered.');
  }
  revalidatePath('/admin');
  revalidatePath('/business');
  revalidatePath('/business/leave');
}

export async function approveBusinessLeaveRequest(formData: FormData) {
  await requireAdmin();
  const requestId = String(formData.get('requestId') ?? '').trim();
  if (!requestId || formData.get('settledConfirmed') !== 'yes') return;

  const client = await pool.connect();
  let outcome: {
    organizationId: string; organizationName: string; telegramUserId: string | null;
    retained: boolean; offers: { groupChatId: string | null; groupMessageId: string | null; channelChatId: string | null; channelMessageId: string | null }[];
  } | null = null;
  try {
    await client.query('BEGIN');
    const { rows: requests } = await client.query<{ organizationId: string; status: string }>(
      `SELECT "organizationId", status FROM "LeaveRequest" WHERE id = $1 FOR UPDATE`,
      [requestId],
    );
    const request = requests[0];
    if (!request || request.status !== 'PENDING') {
      await client.query('ROLLBACK');
      return;
    }
    const { rows: organizations } = await client.query<{ id: string; name: string; telegramUserId: string | null; auditRef: string }>(
      `SELECT id, name, "telegramUserId"::text AS "telegramUserId", "auditRef"::text AS "auditRef"
       FROM "Organization" WHERE id = $1 FOR UPDATE`,
      [request.organizationId],
    );
    const org = organizations[0];
    if (!org) {
      await client.query('ROLLBACK');
      return;
    }
    const { rows: offers } = await client.query<{
      groupChatId: string | null; groupMessageId: string | null;
      channelChatId: string | null; channelMessageId: string | null; status: string;
    }>(
      `SELECT o."groupChatId", t."groupMessageId", o."channelChatId", t."channelMessageId", t.status
       FROM "TutoringOffer" t JOIN "Organization" o ON o.id = t."organizationId"
       WHERE t."organizationId" = $1 FOR UPDATE OF t`,
      [org.id],
    );
    await client.query(
      `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef", metadata)
       VALUES ($1::uuid, 'AGENCY', 'ACCOUNT_LEFT', 'ORGANIZATION', $2, $3::jsonb)`,
      [org.auditRef, org.id, JSON.stringify({ closedOpenOffers: offers.filter((o) => o.status === 'OPEN').length, removedOfferPosts: offers.length, settlementConfirmed: true })],
    );
    await client.query(
      `UPDATE "LeaveRequest" SET status = 'APPROVED', "decidedAt" = now(), "settledConfirmed" = true WHERE id = $1`,
      [requestId],
    );
    await client.query(
      `DELETE FROM "OfferDelivery" WHERE "offerId" IN (SELECT id FROM "TutoringOffer" WHERE "organizationId" = $1)`,
      [org.id],
    );
    await client.query(`DELETE FROM "TutoringOffer" WHERE "organizationId" = $1`, [org.id]);
    await client.query(`DELETE FROM "LeaveRequest" WHERE "organizationId" = $1`, [org.id]);
    await client.query(`DELETE FROM "OrganizationEvent" WHERE "organizationId" = $1`, [org.id]);
    if (org.telegramUserId) {
      await client.query(`DELETE FROM "Feedback" WHERE "fromTelegramId" = $1`, [Number(org.telegramUserId)]);
      await client.query(`DELETE FROM "BusinessSignup" WHERE "telegramId" = $1`, [Number(org.telegramUserId)]);
      await client.query(`DELETE FROM "SignupChat" WHERE "telegramId" = $1`, [Number(org.telegramUserId)]);
    }
    const { rows: references } = await client.query(
      `SELECT
         EXISTS (SELECT 1 FROM "Assignment" WHERE "organizationId" = $1) AS has_assignments,
         EXISTS (SELECT 1 FROM "Subscription" WHERE "organizationId" = $1) AS has_subscriptions`,
      [org.id],
    );
    const retained = Boolean(references[0]?.has_assignments || references[0]?.has_subscriptions);
    if (retained) {
      await client.query(
        `UPDATE "Organization"
         SET status = 'LEFT',
             name = 'Former NextTutor business',
             "telegramUsername" = 'former_' || substr(replace("auditRef"::text, '-', ''), 1, 16),
             "telegramUserId" = NULL, "ownerUsername" = NULL, "channelUsername" = NULL,
             description = NULL, "paymentReference" = NULL, "groupChatId" = NULL,
             "channelChatId" = NULL, "chatUsername" = NULL, "setupStep" = NULL,
             "verifyCode" = NULL, "setupExpiresAt" = NULL, "templateStep" = NULL,
             "postHeader" = NULL, "postFooter" = NULL, "postTemplate" = NULL,
             language = 'EN', "postDestination" = 'GROUP'
         WHERE id = $1`,
        [org.id],
      );
    } else {
      await client.query(`DELETE FROM "Organization" WHERE id = $1`, [org.id]);
    }
    outcome = { organizationId: org.id, organizationName: org.name, telegramUserId: org.telegramUserId, retained, offers };
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  if (!outcome) return;
  for (const offer of outcome.offers) {
    if (offer.groupChatId && offer.groupMessageId) {
      await callTelegram('deleteMessage', { chat_id: Number(offer.groupChatId), message_id: Number(offer.groupMessageId) });
    }
    if (offer.channelChatId && offer.channelMessageId) {
      await callTelegram('deleteMessage', { chat_id: Number(offer.channelChatId), message_id: Number(offer.channelMessageId) });
    }
  }
  if (outcome.telegramUserId) {
    await callTelegram('sendMessage', {
      chat_id: Number(outcome.telegramUserId),
      text: 'Your NextTutor account has been closed, as requested. Your personal account details have been removed.',
    });
  }
  revalidatePath('/admin');
  revalidatePath('/business');
  revalidatePath('/business/leave');
}

export async function setSeferStatus(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get('id') ?? '').trim();
  const status = String(formData.get('status') ?? '');
  if (!id || !['APPROVED','REJECTED'].includes(status)) return;
  const { rows } = await pool.query<{ name: string; subCity: string; proposedByTelegramId: string | null }>(
    `UPDATE "Sefer" SET status = $2
     WHERE id = $1 AND status = 'PENDING'
     RETURNING name, "subCity", "proposedByTelegramId"::text AS "proposedByTelegramId"`,
    [id, status],
  );
  if (!rows[0]) return;
  await recordAdminAudit(status === 'APPROVED' ? 'SEFER_APPROVED' : 'SEFER_REJECTED', 'SEFER', null, { seferId: id, name: rows[0].name, subCity: rows[0].subCity });
  if (rows[0].proposedByTelegramId) {
    await callTelegram('sendMessage', {
      chat_id: Number(rows[0].proposedByTelegramId),
      text: status === 'APPROVED'
        ? `Your sefer suggestion “${rows[0].name}” in ${rows[0].subCity} has been approved.`
        : `Your sefer suggestion “${rows[0].name}” in ${rows[0].subCity} was not approved.`,
    });
  }
  revalidatePath('/admin');
}

export async function approveBusinessSignup(formData: FormData) {
  await requireAdmin();
  const orgId = String(formData.get('orgId') ?? '').trim();
  const template = String(formData.get('template') ?? '').trim();
  if (!orgId || !template || template.length > 4000) return;
  const invalid = validateOfferTemplate(template);
  if (invalid.length) throw new Error(`Unsupported offer template placeholders: ${invalid.map((name) => `{${name}}`).join(', ')}`);

  const client = await pool.connect();
  let business: { id: string; name: string; telegramUserId: string | null; auditRef: string } | undefined;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ id: string; name: string; telegramUserId: string | null; auditRef: string }>(
      `UPDATE "Organization" SET status = 'ACTIVE', "postTemplate" = $2
       WHERE id = $1 AND status = 'PENDING_APPROVAL'
       RETURNING id, name, "telegramUserId"::text AS "telegramUserId", "auditRef"::text AS "auditRef"`,
      [orgId, template],
    );
    business = rows[0];
    if (business) {
      await client.query(
        `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
         VALUES ($1::uuid, 'AGENCY', 'REGISTRATION_APPROVED', 'ORGANIZATION', $2::uuid)`,
        [business.auditRef, orgId],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  if (!business) return;
  if (business.telegramUserId) {
    const sent = await callTelegram('sendMessage', {
      chat_id: Number(business.telegramUserId),
      text: 'Your business is approved. Welcome to NextTutor! Your offers will use the template NextTutor set up with you. Send /new to create your first offer, or use the app.',
    });
    if (!sent) console.error('Business approval was saved, but the Telegram notification could not be delivered.');
  }
  revalidatePath('/admin');
  revalidatePath('/business');
}

export async function rejectBusinessSignup(formData: FormData) {
  await requireAdmin();
  const orgId = String(formData.get('orgId') ?? '').trim();
  if (!orgId) return;

  const client = await pool.connect();
  let business: { name: string; telegramUsername: string; telegramUserId: string | null; auditRef: string } | undefined;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ name: string; telegramUsername: string; telegramUserId: string | null; auditRef: string }>(
      `UPDATE "Organization" SET status = 'REJECTED'
       WHERE id = $1 AND status = 'PENDING_APPROVAL'
       RETURNING name, "telegramUsername", "telegramUserId"::text AS "telegramUserId", "auditRef"::text AS "auditRef"`,
      [orgId],
    );
    business = rows[0];
    if (business) {
      await client.query(
        `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
         VALUES ($1::uuid, 'AGENCY', 'REGISTRATION_REJECTED', 'ORGANIZATION', $2::uuid)`,
        [business.auditRef, orgId],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  if (!business) return;
  if (business.telegramUserId) {
    const sent = await callTelegram('sendMessage', {
      chat_id: Number(business.telegramUserId),
      text: 'Your business registration was not approved. Please contact NextTutor for more information.',
    });
    if (!sent) console.error('Business rejection was saved, but the Telegram notification could not be delivered.');
  }
  revalidatePath('/admin');
  revalidatePath('/business');
}

export async function setTutorAccountStatus(formData: FormData) {
  await requireAdmin();
  const tutorId = String(formData.get('tutorId') ?? '').trim();
  const status = String(formData.get('status') ?? '').trim();
  const reason = String(formData.get('reason') ?? '').trim().slice(0, 250);
  if (!tutorId || !['ACTIVE', 'PAUSED'].includes(status)) return;
  if (status === 'PAUSED' && reason.length < 5) return;

  const session = await getSession();
  if (!session) notFound();
  const { rows: updated } = await pool.query<{ id: string }>(
    `WITH actor AS (
       SELECT "auditRef" FROM "TelegramSubscriber" WHERE "telegramId" = $3
     ),
     changed AS (
       UPDATE "TelegramSubscriber"
       SET status = $2::"SubscriberStatus"
       WHERE id = $1 AND status <> 'STOPPED' AND status <> $2::"SubscriberStatus"
         AND EXISTS (SELECT 1 FROM actor)
       RETURNING id, "auditRef"
     ),
     logged AS (
       INSERT INTO "AuditEvent"
         ("actorRef", "actorType", action, "entityType", "entityRef", metadata)
       SELECT actor."auditRef", 'SYSTEM',
              CASE WHEN $2 = 'PAUSED' THEN 'TUTOR_ACCOUNT_PAUSED' ELSE 'TUTOR_ACCOUNT_REACTIVATED' END,
              'TUTOR', changed."auditRef",
              jsonb_build_object('adminTelegramId', $3::bigint, 'subscriberId', changed.id, 'reason', NULLIF($4, ''))
       FROM actor CROSS JOIN changed
       RETURNING id
     )
     SELECT changed.id FROM changed CROSS JOIN logged`,
    [tutorId, status, Number(session.telegramId), reason],
  );
  if (!updated[0]) return;
  revalidatePath('/admin');
}


export async function bulkSetReportStatus(formData: FormData) {
  await requireAdmin();
  const ids = [...new Set(formData.getAll('reportIds').map((value) => String(value).trim()).filter(Boolean))].slice(0, 50);
  const status = String(formData.get('status') ?? '').trim();
  if (!ids.length || !['REVIEWED', 'DISMISSED'].includes(status)) return;

  const session = await getSession();
  if (!session) notFound();
  const { rows } = await pool.query<{ changedCount: number }>(
    `WITH actor AS (
       SELECT "auditRef" FROM "TelegramSubscriber" WHERE "telegramId" = $3
     ),
     changed AS (
       UPDATE "Report"
       SET status = $2
       WHERE id = ANY($1::text[]) AND status = 'OPEN'
         AND EXISTS (SELECT 1 FROM actor)
       RETURNING id
     ),
     logged AS (
       INSERT INTO "AuditEvent"
         ("actorRef", "actorType", action, "entityType", metadata)
       SELECT actor."auditRef", 'SYSTEM',
              CASE WHEN $2 = 'REVIEWED' THEN 'REPORTS_BULK_REVIEWED' ELSE 'REPORTS_BULK_DISMISSED' END,
              'REPORT',
              jsonb_build_object('count', (SELECT count(*) FROM changed),
                                 'reportIds', COALESCE((SELECT jsonb_agg(id) FROM changed), '[]'::jsonb),
                                 'adminTelegramId', $3::bigint)
       FROM actor
       WHERE EXISTS (SELECT 1 FROM changed)
       RETURNING id
     )
     SELECT (SELECT count(*)::int FROM changed) AS "changedCount"
     WHERE EXISTS (SELECT 1 FROM logged)`,
    [ids, status, Number(session.telegramId)],
  );
  if (rows[0]?.changedCount) revalidatePath('/admin');
}



export async function sendPendingBusinessReminder(formData: FormData) {
  await requireAdmin();
  const orgId = String(formData.get('orgId') ?? '').trim();
  if (!orgId || orgId.length > 100) return;

  const { rows } = await pool.query<{ id: string; name: string; telegramUserId: string | null; auditRef: string; lastReminderAt: Date | null }>(
    `SELECT o.id, o.name, o."telegramUserId"::text AS "telegramUserId", o."auditRef"::text AS "auditRef",
       (SELECT max(e."createdAt") FROM "AuditEvent" e
        WHERE e.action = 'BUSINESS_APPROVAL_REMINDER_SENT' AND e."entityRef" = o."auditRef") AS "lastReminderAt"
     FROM "Organization" o WHERE o.id = $1 AND o.status = 'PENDING_APPROVAL'`,
    [orgId],
  );
  const business = rows[0];
  if (!business?.telegramUserId) return;
  if (business.lastReminderAt && Date.now() - new Date(business.lastReminderAt).getTime() < 24 * 60 * 60 * 1000) return;

  const sent = await callTelegram('sendMessage', {
    chat_id: Number(business.telegramUserId),
    text: 'A quick update from NextTutor: your business registration is still awaiting review. You do not need to submit it again. We will notify you when the review is complete.',
  });
  if (!sent) throw new Error('The reminder could not be delivered through Telegram.');
  await recordAdminAudit('BUSINESS_APPROVAL_REMINDER_SENT', 'ORGANIZATION', business.auditRef, {
    organizationId: business.id,
    organizationName: business.name,
    cooldownHours: 24,
  });
  revalidatePath('/admin');
}

export async function activateBusinessSubscription(formData: FormData) {
  await requireAdmin();
  const session = await getSession();
  if (!session) notFound();

  const organizationId = String(formData.get('organizationId') ?? '').trim();
  const plan = String(formData.get('plan') ?? '').trim();
  const paymentReference = String(formData.get('paymentReference') ?? '').trim().slice(0, 100);
  if (!organizationId || !['NORMAL', 'PREMIUM'].includes(plan) || formData.get('paymentConfirmed') !== 'yes') return;

  const priceEtb = plan === 'PREMIUM' ? 4000 : 2500;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: actors } = await client.query<{ auditRef: string }>(
      `SELECT "auditRef"::text AS "auditRef" FROM "TelegramSubscriber" WHERE "telegramId" = $1`,
      [Number(session.telegramId)],
    );
    if (!actors[0]) throw new Error('Admin audit identity was not found.');

    const { rows: organizations } = await client.query<{ id: string; auditRef: string }>(
      `SELECT id, "auditRef"::text AS "auditRef" FROM "Organization"
       WHERE id = $1 AND status IN ('ACTIVE', 'TRIAL') FOR UPDATE`,
      [organizationId],
    );
    if (!organizations[0]) {
      await client.query('ROLLBACK');
      return;
    }

    await client.query(
      `UPDATE "Subscription" SET status = 'EXPIRED'
       WHERE "organizationId" = $1 AND status = 'ACTIVE'`,
      [organizationId],
    );
    const { rows: subscriptions } = await client.query<{ id: string; endsAt: Date }>(
      `INSERT INTO "Subscription"
         (id, "organizationId", plan, "priceEtb", "paidAt", "startsAt", "endsAt", "premiumUsed", status)
       VALUES (gen_random_uuid()::text, $1, $2, $3, now(), now(), now() + interval '30 days', 0, 'ACTIVE')
       RETURNING id, "endsAt"`,
      [organizationId, plan, priceEtb],
    );
    await client.query(
      `INSERT INTO "AuditEvent"
         ("actorRef", "actorType", action, "entityType", "entityRef", metadata)
       VALUES ($1::uuid, 'SYSTEM', 'BUSINESS_SUBSCRIPTION_ACTIVATED', 'ORGANIZATION', $2, $3::jsonb)`,
      [actors[0].auditRef, organizationId, JSON.stringify({
        subscriptionId: subscriptions[0].id,
        plan,
        priceEtb,
        durationDays: 30,
        paymentConfirmed: true,
        paymentReference: paymentReference || null,
      })],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  revalidatePath('/admin');
  revalidatePath('/business/subscription');
}
