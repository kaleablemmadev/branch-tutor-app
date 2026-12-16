'use server';

import { redirect } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { getAccount } from '@/lib/account';
import { verifyPendingChats, type ChatFailure } from '@/lib/business-chat-verify';

function failureParam(failures: ChatFailure[]): string {
  return encodeURIComponent(failures.map((f) => [f.kind, f.reason, f.detail ?? ''].join(':')).join('|'));
}


const DESTINATIONS = ['GROUP', 'CHANNEL', 'BOTH'] as const;

function cleanUsername(raw: string): string | null {
  const u = raw.trim().replace(/^@/, '');
  return /^[A-Za-z0-9_]{5,32}$/.test(u) ? u : null;
}

// Collects the business details in the app, then hands the chat check to the bot,
// which confirms ownership with the setup code and then sends the business for admin approval.
export async function saveBusiness(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/register/business');

  const account = await getAccount(session.telegramId);
  if (account.business) redirect('/register/business');

  const name = String(formData.get('name') ?? '').trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 100) redirect('/register/business?error=name');

  const destination = String(formData.get('destination') ?? '');
  if (!(DESTINATIONS as readonly string[]).includes(destination)) redirect('/register/business?error=destination');

  const owner = cleanUsername(String(formData.get('ownerUsername') ?? ''));
  if (!owner) redirect('/register/business?error=owner');

  const kinds = destination === 'BOTH' ? ['GROUP', 'CHANNEL'] : [destination];
  const chats: { kind: string; username: string }[] = [];
  for (const kind of kinds) {
    const username = cleanUsername(String(formData.get(kind === 'GROUP' ? 'groupUsername' : 'channelUsername') ?? ''));
    if (!username) redirect(`/register/business?error=${kind === 'GROUP' ? 'group' : 'channel'}`);
    chats.push({ kind, username });
  }

  const telegramId = Number(session.telegramId);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO "BusinessSignup" ("telegramId", "telegramUsername", step, destination, "businessName", "ownerUsername")
       VALUES ($1, $2, 'ADD_BOT', $3, $4, $2)
       ON CONFLICT ("telegramId") DO UPDATE SET
         "telegramUsername" = EXCLUDED."telegramUsername", step = 'ADD_BOT',
         destination = EXCLUDED.destination, "businessName" = EXCLUDED."businessName",
         "ownerUsername" = EXCLUDED."ownerUsername", "updatedAt" = now()`,
      [telegramId, owner, destination, name],
    );
    await client.query(`DELETE FROM "SignupChat" WHERE "telegramId" = $1`, [telegramId]);
    for (const c of chats) {
      await client.query(
        `INSERT INTO "SignupChat" ("telegramId", kind, username) VALUES ($1, $2, $3)`,
        [telegramId, c.kind, c.username],
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }

  // Check the chats now: a chat where the bot is already an admin is recognised straight away.
  const failures = await verifyPendingChats(telegramId);
  if (failures.length) redirect(`/register/business/done?r=${failureParam(failures)}`);
  redirect('/register/business/done');
}
