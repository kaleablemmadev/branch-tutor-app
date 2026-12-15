import 'server-only';
import { isTelegramApiSuccess } from './telegram-response';
import { pool } from './db';

const TELEGRAM_REQUEST_TIMEOUT_MS = 8_000;

// Sends a private message to the admin through the bot. Skipped quietly if not configured.
export async function notifyAdmin(text: string): Promise<void> {
  const adminId = process.env.ADMIN_TELEGRAM_ID;
  if (!adminId) {
    console.error('Admin notice skipped: ADMIN_TELEGRAM_ID is not set.');
    return;
  }
  try {
    await pool.query(`INSERT INTO "OutboundMessage" (recipient, text) VALUES ($1, $2)`, [Number(adminId), text]);
    return;
  } catch (err) {
    console.error('Outbox write failed; sending admin notice directly:', err);
  }
  const token = process.env.BOT_TOKEN;
  if (!token) {
    console.error('Admin notice skipped: BOT_TOKEN is not set.');
    return;
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: Number(adminId), text }),
      cache: 'no-store',
      signal: AbortSignal.timeout(TELEGRAM_REQUEST_TIMEOUT_MS),
    });
    let payload: unknown;
    try {
      payload = await res.json();
    } catch {
      console.error('Admin notice failed: Telegram returned an unreadable response with status', res.status);
      return;
    }
    if (!isTelegramApiSuccess(res.ok, payload)) {
      console.error('Admin notice failed: Telegram rejected the request with status', res.status);
    }
  } catch (err) {
    console.error('Admin notice failed:', err);
  }
}

// Sends a private message to one Telegram user. Failures are logged, never thrown.
export async function sendTelegramMessage(chatId: number, text: string): Promise<void> {
  // Preferred path: write to the durable queue; the bot worker sends with retries.
  try {
    await pool.query(`INSERT INTO "OutboundMessage" (recipient, text) VALUES ($1, $2)`, [chatId, text]);
    return;
  } catch (err) {
    console.error('Outbox write failed; sending directly:', err);
  }
  await sendDirect(chatId, text);
}

async function sendDirect(chatId: number, text: string): Promise<void> {
  const token = process.env.BOT_TOKEN;
  if (!token) return;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
      cache: 'no-store',
      signal: AbortSignal.timeout(TELEGRAM_REQUEST_TIMEOUT_MS),
    });
    let payload: unknown;
    try {
      payload = await res.json();
    } catch {
      console.error('Telegram message failed: unreadable API response with status', res.status);
      return;
    }
    if (!isTelegramApiSuccess(res.ok, payload)) {
      console.error('Telegram message failed: API rejected the request with status', res.status);
    }
  } catch (err) {
    console.error('Telegram message failed:', err);
  }
}
