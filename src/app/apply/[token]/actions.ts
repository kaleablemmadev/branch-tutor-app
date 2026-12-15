'use server';

import { createHash, randomUUID } from 'node:crypto';
import { redirect } from 'next/navigation';
import { pool } from '@/lib/db';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import { parseSubjects } from '@/lib/tutor-rules';

export async function submitExternalTutorApplication(formData: FormData) {
  const token = String(formData.get('token') ?? '').trim();
  const fullName = String(formData.get('fullName') ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const phoneInput = String(formData.get('phoneNumber') ?? '').trim();
  const phoneDigits = phoneInput.replace(/\D/g, '');
  const normalizedDigits = phoneDigits.startsWith('0') ? `251${phoneDigits.slice(1)}` : phoneDigits;
  const phoneNumber = `+${normalizedDigits}`;
  const subCity = String(formData.get('subCity') ?? '');
  const grades = [...new Set(formData.getAll('grades').map(String).filter((grade) => (GRADES as readonly string[]).includes(grade)))];
  const parsedSubjects = parseSubjects(String(formData.get('subjects') ?? ''));
  const genderRaw = String(formData.get('gender') ?? '');
  const gender = genderRaw === '' ? null : genderRaw;
  const experience = String(formData.get('experience') ?? '').trim().slice(0, 500) || null;
  const message = String(formData.get('message') ?? '').trim().slice(0, 500) || null;
  const consent = formData.get('consent') === 'on';

  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) redirect('/apply/invalid');
  if (fullName.length < 2 || !/^\d{9,15}$/.test(normalizedDigits) ||
      !(SUB_CITIES as readonly string[]).includes(subCity) ||
      grades.length === 0 || parsedSubjects.error || parsedSubjects.values.length === 0 ||
      ![null, 'MALE', 'FEMALE'].includes(gender) || !consent) {
    redirect(`/apply/${token}?error=invalid`);
  }

  const tokenHash = createHash('sha256').update(token).digest('hex');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: invites } = await client.query<{ id: string; offerId: string }>(
      `SELECT i.id, i."offerId"
       FROM "ExternalTutorInvite" i
       JOIN "TutoringOffer" t ON t.id = i."offerId"
       JOIN "Organization" o ON o.id = t."organizationId"
       WHERE i."tokenHash" = $1 AND i."expiresAt" > now()
         AND i."revokedAt" IS NULL AND i."usedAt" IS NULL
         AND t.status = 'OPEN' AND o.status IN ('ACTIVE','TRIAL')
       FOR UPDATE OF i`,
      [tokenHash],
    );
    if (!invites[0]) {
      await client.query('ROLLBACK');
      redirect('/apply/invalid');
    }

    await client.query(
      `INSERT INTO "ExternalTutorApplication"
       (id, "inviteId", "offerId", "fullName", "phoneNumber", "subCity", grades, subjects,
        gender, experience, message, "consentAt")
       VALUES ($1,$2,$3,$4,$5,$6,$7::text[],$8::text[],$9,$10,$11,now())`,
      [randomUUID(), invites[0].id, invites[0].offerId, fullName, phoneNumber, subCity,
       grades, parsedSubjects.values, gender, experience, message],
    );
    await client.query(`UPDATE "ExternalTutorInvite" SET "usedAt" = now() WHERE id = $1`, [invites[0].id]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    if ((error as { code?: string }).code === '23505') redirect(`/apply/${token}?error=duplicate`);
    throw error;
  } finally {
    client.release();
  }
  redirect('/apply/complete');
}
