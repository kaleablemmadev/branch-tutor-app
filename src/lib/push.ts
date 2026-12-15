import 'server-only';
import webpush from 'web-push';
import { pool } from './db';
import { isQuietNow } from './features';

// Sends one push per device. Each message uses the same tag, so the phone shows one notification at a time.
// Silently does nothing until the VAPID keys are set.
export async function pushToTutor(telegramId: number, title: string, body: string): Promise<void> {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? 'mailto:admin@example.com', pub, priv);

  const { rows } = await pool.query<{ id: string; token: string; quietFromHour: number | null; quietToHour: number | null }>(
    `SELECT d.id, d.token, s."quietFromHour", s."quietToHour" FROM "PushDevice" d JOIN "TelegramSubscriber" s ON s.id = d."subscriberId"
     WHERE s."telegramId" = $1 AND d.platform = 'web'`,
    [telegramId],
  );
  // No phone alerts during the tutor's quiet hours. The offers still wait in the app.
  if (rows[0] && isQuietNow(rows[0].quietFromHour, rows[0].quietToHour)) return;
  for (const d of rows) {
    try {
      await webpush.sendNotification(JSON.parse(d.token), JSON.stringify({ title, body, url: '/tutor' }), { TTL: 3600 });
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        await pool.query(`DELETE FROM "PushDevice" WHERE id = $1`, [d.id]);
      } else {
        console.error('Push failed:', err);
      }
    }
  }
}
