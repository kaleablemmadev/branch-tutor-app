'use server';

import { randomUUID } from 'node:crypto';
import { redirect } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { notifyAdmin } from '@/lib/telegram';
import { verifyPendingChats, type ChatFailure } from '@/lib/business-chat-verify';

function failureParam(failures: ChatFailure[]): string {
  return encodeURIComponent(failures.map((f) => [f.kind, f.reason, f.detail ?? ''].join(':')).join('|'));
}


// Submits the business for approval once every group or channel is confirmed by Telegram.
// The same record the bot's own flow creates.
export async function verifyBusinessCodes(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/register/business');
  const telegramId = Number(session.telegramId);

  const { rows: chats } = await pool.query<{ kind: string; chatId: string | null; code: string | null; verified: boolean }>(
    `SELECT kind, "chatId"::text AS "chatId", code, verified FROM "SignupChat" WHERE "telegramId" = $1`,
    [telegramId],
  );
  if (chats.length === 0) redirect('/register/business');

  // The owner's sample offer. The admin uses it to build the business template at approval.
  const sample = String(formData.get('sampleOffer') ?? '').trim();
  if (sample.length < 20 || sample.length > 3000) redirect('/register/business/done?error=sample');
  await pool.query(`UPDATE "BusinessSignup" SET "sampleOffer" = $2 WHERE "telegramId" = $1`, [telegramId, sample]);

  // Every chat must be confirmed by Telegram before submitting. Re-check any that are still pending.
  const failures = chats.some((c) => !c.verified) ? await verifyPendingChats(telegramId) : [];
  if (failures.length || chats.some((c) => !c.verified)) redirect(failures.length ? `/register/business/done?r=${failureParam(failures)}` : '/register/business/done?error=not_added');

  const { rows: signupRows } = await pool.query<{ businessName: string; telegramUsername: string; ownerUsername: string; destination: string }>(
    `SELECT "businessName", "telegramUsername", "ownerUsername", destination FROM "BusinessSignup" WHERE "telegramId" = $1`,
    [telegramId],
  );
  const signup = signupRows[0];
  if (!signup) redirect('/register/business');

  const group = chats.find((c) => c.kind === 'GROUP');
  const channel = chats.find((c) => c.kind === 'CHANNEL');
  const orgId = randomUUID();

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ auditRef: string }>(
      `INSERT INTO "Organization"
         (id, name, "telegramUsername", "telegramUserId", "ownerUsername", "paymentReference",
          "groupChatId", "channelChatId", "postDestination", status, "postTemplate")
       VALUES ($1, $2, $3, $4, $5, NULL, $6, $7, $8, 'PENDING_APPROVAL', $9)
       RETURNING "auditRef"`,
      [orgId, signup.businessName, signup.telegramUsername, telegramId, signup.ownerUsername,
        group?.chatId ?? null, channel?.chatId ?? null, signup.destination, sample],
    );
    await client.query(
      `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
       VALUES ($1, 'AGENCY', 'ACCOUNT_REGISTERED', 'ORGANIZATION', $2)`,
      [rows[0].auditRef, orgId],
    );
    await client.query(`DELETE FROM "SignupChat" WHERE "telegramId" = $1`, [telegramId]);
    await client.query(`DELETE FROM "BusinessSignup" WHERE "telegramId" = $1`, [telegramId]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }

  await notifyAdmin(`New business waiting for approval\n\nName: ${signup.businessName}\nOwner: @${signup.ownerUsername}\n\nSample offer:\n${sample}\n\nReview it with /signups in the bot. Approving asks for the template.`);
  redirect('/register/business');
}

// Re-checks the chats still waiting, for example after the owner has added the bot as admin.
export async function recheckBusinessChats() {
  const session = await getSession();
  if (!session) redirect('/signin?next=/register/business');
  const failures = await verifyPendingChats(Number(session.telegramId));
  if (failures.length) redirect(`/register/business/done?r=${failureParam(failures)}`);
  redirect('/register/business/done');
}
