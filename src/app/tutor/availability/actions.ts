'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';

export async function saveAvailability(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor/availability');
  const entries: { day: number; start: string; end: string }[] = [];
  for (let day = 0; day < 7; day++) {
    if (formData.get(`enabled-${day}`) !== 'on') continue;
    const start = String(formData.get(`start-${day}`) ?? '');
    const end = String(formData.get(`end-${day}`) ?? '');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(end) || start >= end) redirect('/tutor/availability?error=time');
    entries.push({ day, start, end });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ id: string }>(`SELECT id FROM "TelegramSubscriber" WHERE "telegramId" = $1 FOR UPDATE`, [Number(session.telegramId)]);
    if (!rows[0]) { await client.query('ROLLBACK'); redirect('/register/tutor'); }
    await client.query(`DELETE FROM "TutorAvailability" WHERE "subscriberId" = $1`, [rows[0].id]);
    for (const item of entries) {
      await client.query(`INSERT INTO "TutorAvailability" ("subscriberId", "dayOfWeek", "startTime", "endTime") VALUES ($1, $2, $3::time, $4::time)`, [rows[0].id, item.day, item.start, item.end]);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally { client.release(); }
  revalidatePath('/tutor');
  revalidatePath('/tutor/availability');
  redirect('/tutor/availability?saved=1');
}
