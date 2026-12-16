import 'server-only';
import { pool } from '@/lib/db';
import { checkBusinessChat, type ChatCheckReason, type ChatKind } from '@/lib/telegram-chat-check';

// Checks every pending chat for one business signup and records the ones that pass.
// Returns every failure so the page can say what to fix for each chat.
export type ChatFailure = { kind: ChatKind; reason: ChatCheckReason; detail?: string };

export async function verifyPendingChats(telegramId: number): Promise<ChatFailure[]> {
  const { rows: chats } = await pool.query<{ kind: ChatKind; username: string; verified: boolean }>(
    `SELECT kind, username, verified FROM "SignupChat" WHERE "telegramId" = $1 ORDER BY kind`,
    [telegramId],
  );

  const failures: ChatFailure[] = [];
  for (const c of chats) {
    if (c.verified) continue;

    const result = await checkBusinessChat(c.kind, c.username, telegramId);
    if (!result.ok) {
      failures.push({ kind: c.kind, reason: result.reason, detail: result.detail });
      continue;
    }

    // Reject a chat that another business already uses.
    const { rows: used } = await pool.query(
      `SELECT 1 FROM "Organization" WHERE "groupChatId" = $1 OR "channelChatId" = $1`,
      [result.chatId],
    );
    if (used.length > 0) {
      failures.push({ kind: c.kind, reason: 'already_registered' });
      continue;
    }

    await pool.query(
      `UPDATE "SignupChat" SET "chatId" = $3, code = NULL, verified = true WHERE "telegramId" = $1 AND kind = $2`,
      [telegramId, c.kind, result.chatId],
    );
  }
  return failures;
}
