import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import { pool } from '@/lib/db';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import { parseSubjects } from '@/lib/tutor-rules';

// Shared by the website form (server action) and the mobile API. Same rules, same writes.
export type ExternalApplicantInput = {
  token: string;
  fullName: string;
  phoneNumber: string;
  subCity: string;
  grades: string[];
  subjects: string;
  gender: string | null;
  experience: string | null;
  message: string | null;
  consent: boolean;
};

export type ExternalApplicantResult =
  | { ok: true }
  | { ok: false; reason: 'invalid' | 'duplicate' | 'token' };

export function parseExternalApplicant(raw: Record<string, unknown>, grades: string[]): ExternalApplicantInput {
  const str = (v: unknown) => (v == null ? '' : String(v));
  const genderRaw = str(raw.gender);
  return {
    token: str(raw.token).trim(),
    fullName: str(raw.fullName).replace(/\s+/g, ' ').trim().slice(0, 80),
    phoneNumber: str(raw.phoneNumber).trim(),
    subCity: str(raw.subCity),
    grades,
    subjects: str(raw.subjects),
    gender: genderRaw === '' ? null : genderRaw,
    experience: str(raw.experience).trim().slice(0, 500) || null,
    message: str(raw.message).trim().slice(0, 500) || null,
    consent: raw.consent === 'on' || raw.consent === 'true' || raw.consent === true,
  };
}

export async function submitExternalApplicant(input: ExternalApplicantInput): Promise<ExternalApplicantResult> {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(input.token)) return { ok: false, reason: 'token' };

  const phoneDigits = input.phoneNumber.replace(/\D/g, '');
  const normalizedDigits = phoneDigits.startsWith('0') ? `251${phoneDigits.slice(1)}` : phoneDigits;
  const phoneNumber = `+${normalizedDigits}`;
  const grades = [...new Set(input.grades.filter((grade) => (GRADES as readonly string[]).includes(grade)))];
  const parsedSubjects = parseSubjects(input.subjects);

  if (input.fullName.length < 2 || !/^\d{9,15}$/.test(normalizedDigits) ||
      !(SUB_CITIES as readonly string[]).includes(input.subCity) ||
      grades.length === 0 || parsedSubjects.error || parsedSubjects.values.length === 0 ||
      ![null, 'MALE', 'FEMALE'].includes(input.gender) || !input.consent) {
    return { ok: false, reason: 'invalid' };
  }

  const tokenHash = createHash('sha256').update(input.token).digest('hex');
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
      return { ok: false, reason: 'token' };
    }

    await client.query(
      `INSERT INTO "ExternalTutorApplication"
       (id, "inviteId", "offerId", "fullName", "phoneNumber", "subCity", grades, subjects,
        gender, experience, message, "consentAt")
       VALUES ($1,$2,$3,$4,$5,$6,$7::text[],$8::text[],$9,$10,$11,now())`,
      [randomUUID(), invites[0].id, invites[0].offerId, input.fullName, phoneNumber, input.subCity,
       grades, parsedSubjects.values, input.gender, input.experience, input.message],
    );
    await client.query(`UPDATE "ExternalTutorInvite" SET "usedAt" = now() WHERE id = $1`, [invites[0].id]);
    await client.query('COMMIT');
    return { ok: true };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    if ((error as { code?: string }).code === '23505') return { ok: false, reason: 'duplicate' };
    throw error;
  } finally {
    client.release();
  }
}
