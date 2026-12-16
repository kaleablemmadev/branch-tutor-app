import 'server-only';

// Checks a business group or channel with the Telegram Bot API at the moment the owner registers,
// so a chat where the bot is already an admin is recognised without waiting for an "added" event.

export type ChatKind = 'GROUP' | 'CHANNEL';
export type ChatCheckReason =
  | 'not_found'        // the @username does not match a public group or channel
  | 'wrong_type'       // the username is a different kind of chat
  | 'bot_not_admin'    // the bot is not an admin of the chat
  | 'owner_not_admin'  // the signed-in owner is not an admin or creator of the chat
  | 'already_registered' // another business already uses this chat
  | 'unavailable';     // Telegram could not be reached, or BOT_TOKEN is missing

export type ChatCheck =
  | { ok: true; chatId: string; title: string }
  | { ok: false; reason: ChatCheckReason; detail?: string };

type ApiResult<T> = { ok: true; result: T } | { ok: false; code: number };

function token(): string | null {
  return process.env.BOT_TOKEN ?? process.env.TELEGRAM_BOT_TOKEN ?? null;
}

async function callApi<T>(method: string, payload: Record<string, unknown>): Promise<ApiResult<T>> {
  const t = token();
  if (!t) return { ok: false, code: 0 };
  try {
    const res = await fetch(`https://api.telegram.org/bot${t}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    const data = (await res.json().catch(() => null)) as { ok?: boolean; result?: T; error_code?: number } | null;
    if (!data?.ok || data.result === undefined) return { ok: false, code: data?.error_code ?? res.status };
    return { ok: true, result: data.result };
  } catch {
    return { ok: false, code: 0 };
  }
}

let botIdCache: number | null = null;
async function botId(): Promise<number | null> {
  if (botIdCache) return botIdCache;
  const me = await callApi<{ id: number }>('getMe', {});
  if (!me.ok) return null;
  botIdCache = me.result.id;
  return botIdCache;
}

type Member = { status: string; can_post_messages?: boolean };
const ADMIN_STATUSES = ['administrator', 'creator'];

export async function checkBusinessChat(kind: ChatKind, username: string, ownerTelegramId: number): Promise<ChatCheck> {
  const chat = await callApi<{ id: number; type: string; title?: string }>('getChat', { chat_id: `@${username}` });
  if (!chat.ok) {
    return { ok: false, reason: chat.code === 400 ? 'not_found' : 'unavailable' };
  }

  const isChannel = chat.result.type === 'channel';
  const isGroup = chat.result.type === 'group' || chat.result.type === 'supergroup';
  if ((kind === 'CHANNEL' && !isChannel) || (kind === 'GROUP' && !isGroup)) {
    return { ok: false, reason: 'wrong_type' };
  }

  const bot = await botId();
  if (!bot) return { ok: false, reason: 'unavailable' };

  const botMember = await callApi<Member>('getChatMember', { chat_id: chat.result.id, user_id: bot });
  if (!botMember.ok) return { ok: false, reason: 'bot_not_admin' };
  if (botMember.result.status !== 'administrator') return { ok: false, reason: 'bot_not_admin' };
  if (isChannel && botMember.result.can_post_messages === false) return { ok: false, reason: 'bot_not_admin' };

  const owner = await callApi<Member>('getChatMember', { chat_id: chat.result.id, user_id: ownerTelegramId });
  if (!owner.ok) return { ok: false, reason: 'owner_not_admin', detail: 'not a member of this chat' };
  if (!ADMIN_STATUSES.includes(owner.result.status)) {
    return { ok: false, reason: 'owner_not_admin', detail: `Telegram reports your status as "${owner.result.status}"` };
  }

  return { ok: true, chatId: String(chat.result.id), title: chat.result.title ?? username };
}
