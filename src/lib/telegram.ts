import 'server-only';

// Sends a private message to the admin through the bot. Skipped quietly if not configured.
export async function notifyAdmin(text: string): Promise<void> {
  const token = process.env.BOT_TOKEN;
  const adminId = process.env.ADMIN_TELEGRAM_ID;
  if (!token || !adminId) {
    console.error('Admin notice skipped: BOT_TOKEN or ADMIN_TELEGRAM_ID is not set.');
    return;
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: Number(adminId), text }),
      cache: 'no-store',
    });
    if (!res.ok) console.error('Admin notice failed with status', res.status);
  } catch (err) {
    console.error('Admin notice failed:', err);
  }
}
