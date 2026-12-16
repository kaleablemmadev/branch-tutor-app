'use server';

import { notFound } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { SUB_CITIES } from '@/lib/areas';

// Direct offers are posted by NextTutor itself (organization 'nexttutor-direct'), as the bot's /sendoffer does.
const DIRECT_ORG_ID = 'nexttutor-direct';
const WEEKS_PER_MONTH = 4.33;

async function requireAdmin() {
  const session = await getSession();
  const adminId = Number(process.env.ADMIN_TELEGRAM_ID ?? 0);
  if (!session || !adminId || Number(session.telegramId) !== adminId) notFound();
}

const text = (v: FormDataEntryValue | null, max: number) => String(v ?? '').trim().slice(0, max);
const list = (v: FormDataEntryValue | null, max: number) =>
  String(v ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, max);

export async function createDirectOffer(formData: FormData): Promise<void> {
  await requireAdmin();
  const subCity = text(formData.get('subCity'), 60);
  const grades = list(formData.get('grades'), 12);
  const subjects = list(formData.get('subjects'), 12);
  const unit = formData.get('unit') === 'HOUR' ? 'HOUR' : 'MONTH';
  const amount = Math.round(Number(formData.get('amount')));
  const sessionsPerWeek = Math.round(Number(formData.get('sessionsPerWeek')));
  const sessionHours = Math.round(Number(formData.get('sessionHours')));
  const gender = String(formData.get('gender') ?? '');
  const preferredTutorGender = gender === 'MALE' || gender === 'FEMALE' ? gender : null;
  const locationDetail = text(formData.get('locationDetail'), 200) || null;
  const requirements = text(formData.get('requirements'), 500) || null;
  const contact = text(formData.get('contact'), 64) || null;

  if (!SUB_CITIES.includes(subCity as (typeof SUB_CITIES)[number])) throw new Error('Choose a sub-city from the list.');
  if (grades.length === 0 || subjects.length === 0) throw new Error('Add at least one grade and one subject.');
  if (!(amount > 0) || !(sessionsPerWeek > 0) || !(sessionHours > 0)) throw new Error('Pay, sessions and hours must be positive.');

  const rawMonthly = unit === 'HOUR' ? amount * sessionHours * sessionsPerWeek * WEEKS_PER_MONTH : amount;
  const monthly = Math.round(rawMonthly / 50) * 50;
  const title = `${subjects[0]} tutor (${grades.join(', ')})`.slice(0, 120);

  await pool.query(
    `WITH created_offer AS (
        INSERT INTO "TutoringOffer"
         ("organizationId", "title", "gradeLevel", "gradeLevels", "subject", "subjects",
          "subCity", "locationDetail", "monthlySalaryEtb", "salaryUnit",
          "salaryAmountEtb", "sessionHours", "sessionsPerWeek",
          "preferredTutorGender", "requirements", "contactUsername", "status")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, 'OPEN')
         RETURNING id, "organizationId"
     ), audited AS (
        INSERT INTO "AuditEvent"
            ("actorRef", "actorType", action, "entityType", "entityRef", metadata)
        SELECT o."auditRef", 'SYSTEM', 'OFFER_CREATED', 'TUTORING_OFFER', created_offer.id::uuid, '{"source":"admin-direct"}'::jsonb
        FROM created_offer
        JOIN "Organization" o ON o.id = created_offer."organizationId" 
     )
     SELECT id FROM created_offer`,
    [
      DIRECT_ORG_ID, title, grades[0], grades, subjects[0], subjects, subCity, locationDetail,
      monthly, unit, amount, sessionHours, sessionsPerWeek, preferredTutorGender, requirements, contact,
    ],
  );
  revalidatePath('/admin/direct-offers');
}

export async function closeDirectOffer(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get('id') ?? '');
  if (!/^[A-Za-z0-9-]{1,64}$/.test(id)) throw new Error('Invalid offer.');
  await pool.query(
    `UPDATE "TutoringOffer" SET status = 'CLOSED', "closedAt" = now()
      WHERE id = $1 AND "organizationId" = $2 AND status = 'OPEN'`,
    [id, DIRECT_ORG_ID],
  );
  revalidatePath('/admin/direct-offers');
}
