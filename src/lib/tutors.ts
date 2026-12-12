import 'server-only';
import { pool } from './db';

export type TutorProfile = {
  telegramId: string;
  firstName: string | null;
  subCity: string | null;
  grades: string[];
  gender: string | null;
  minSalaryEtb: number | null;
  subjects: string[];
  status: string;
  pausedUntil: Date | null;
};

// Same lookup the bot uses to decide if someone is a registered tutor (subCity set).
export async function getTutorProfile(telegramId: number): Promise<TutorProfile | null> {
  const { rows } = await pool.query<TutorProfile>(
    `SELECT "telegramId"::text AS "telegramId", "firstName", "subCity", grades, gender,
            "minSalaryEtb", subjects, status, "pausedUntil"
     FROM "TelegramSubscriber"
     WHERE "telegramId" = $1 AND "subCity" IS NOT NULL`,
    [telegramId],
  );
  return rows[0] ?? null;
}

export type OpenOffer = {
  id: string;
  title: string;
  subject: string | null;
  subjects: string[];
  gradeLevels: string[];
  subCity: string;
  locationDetail: string | null;
  sessionsPerWeek: number;
  salaryUnit: string;
  salaryAmountEtb: number | null;
  monthlySalaryEtb: number;
  preferredTutorGender: string | null;
  requirements: string | null;
  postedAt: Date;
  agencyName: string;
};

export type OfferFilters = { grades: string[]; areas: string[]; gender: 'MALE' | 'FEMALE' | null };

// Mirrors the bot's /search query (bot/src/search.ts), so both show the same offers.
// Offers from businesses that are waiting for approval, rejected or have left are hidden.
export async function searchOffers(f: OfferFilters): Promise<OpenOffer[]> {
  const { rows } = await pool.query<OpenOffer>(
    `SELECT t.id, t.title, t.subject, t.subjects, t."gradeLevels", t."subCity", t."locationDetail",
            t."sessionsPerWeek", t."salaryUnit", t."salaryAmountEtb", t."monthlySalaryEtb",
            t."preferredTutorGender", t.requirements, t."postedAt", o.name AS "agencyName"
     FROM "TutoringOffer" t
     JOIN "Organization" o ON o.id = t."organizationId"
     WHERE t.status = 'OPEN'
       AND o.status IN ('ACTIVE', 'TRIAL')
       AND (cardinality($1::text[]) = 0 OR t."gradeLevels" && $1::text[])
       AND (cardinality($2::text[]) = 0 OR t."subCity" = ANY($2::text[]))
       AND ($3::text IS NULL OR t."preferredTutorGender" IS NULL OR t."preferredTutorGender" = $3::text)
     ORDER BY t."postedAt" DESC
     LIMIT 20`,
    [f.grades, f.areas, f.gender],
  );
  return rows;
}
