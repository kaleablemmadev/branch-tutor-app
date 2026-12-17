import 'server-only';
import { pool } from '@/lib/db';
import { verifyPendingChats, type ChatFailure } from '@/lib/business-chat-verify';

const DESTINATIONS = ['GROUP', 'CHANNEL', 'BOTH'] as const;

export type BusinessInput = {
  name: string;
  destination: string;
  ownerUsername: string;
  groupUsername?: string;
  channelUsername?: string;
};

export type BusinessResult =
  | { ok: true; failures: ChatFailure[] }
  | { ok: false; error: 'name' | 'destination' | 'owner' | 'group' | 'channel' };

function cleanUsername(raw: string): string | null {
  const u = raw.trim().replace(/^@/, '');
  return /^[A-Za-z0-9_]{5,32}$/.test(u) ? u : null;
}

// Shared by the web form and the mobile app. Saves the business details, then checks the chats.
// The caller is responsible for the session and the "already registered" check.
export async function registerBusiness(telegramId: number, input: BusinessInput): Promise<BusinessResult> {
  const name = String(input.name ?? '').trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 100) return { ok: false, error: 'name' };

  const destination = String(input.destination ?? '');
  if (!(DESTINATIONS as readonly string[]).includes(destination)) return { ok: false, error: 'destination' };

  const owner = cleanUsername(String(input.ownerUsername ?? ''));
  if (!owner) return { ok: false, error: 'owner' };

  const kinds = destination === 'BOTH' ? ['GROUP', 'CHANNEL'] : [destination];
  const chats: { kind: string; username: string }[] = [];
  for (const kind of kinds) {
    const raw = kind === 'GROUP' ? input.groupUsername : input.channelUsername;
    const username = cleanUsername(String(raw ?? ''));
    if (!username) return { ok: false, error: kind === 'GROUP' ? 'group' : 'channel' };
    chats.push({ kind, username });
  }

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

  // A chat where the bot is already an admin is recognised straight away.
  const failures = await verifyPendingChats(telegramId);
  return { ok: true, failures };
}
