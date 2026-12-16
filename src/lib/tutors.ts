import 'server-only';
import { pool } from './db';
import { canSeeOfferSql } from './early-access';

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
  seferId: string | null;
  seferName: string | null;
  pendingSefer: string | null;
  phoneNumber: string | null;
  quietFromHour: number | null;
  quietToHour: number | null;
};

// Same lookup the bot uses to decide if someone is a registered tutor (subCity set).
export async function getTutorProfile(telegramId: number): Promise<TutorProfile | null> {
  const { rows } = await pool.query<TutorProfile>(
    `SELECT ts."telegramId"::text AS "telegramId", ts."firstName", ts."subCity", ts.grades, ts.gender,
            ts."minSalaryEtb", ts.subjects, ts.status, ts."pausedUntil",
            ts."seferId", s.name AS "seferName", ts."phoneNumber", ts."quietFromHour", ts."quietToHour",
            (SELECT p.name FROM "Sefer" p WHERE p."proposedByTelegramId" = ts."telegramId" AND p.status = 'PENDING'
             ORDER BY p."createdAt" DESC LIMIT 1) AS "pendingSefer"
     FROM "TelegramSubscriber" ts
     LEFT JOIN "Sefer" s ON s.id = ts."seferId"
     WHERE ts."telegramId" = $1 AND ts."subCity" IS NOT NULL`,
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
  seferId: string | null;
};

export type OfferFilters = {
  grades: string[];
  areas: string[];
  gender: 'MALE' | 'FEMALE' | null;
  // The tutor's own gender. Offers asking for the other gender are never shown.
  tutorGender: string | null;
  // The tutor's Telegram ID. Offers from sefers the tutor marked "Too far" are never shown again.
  tutorTelegramId?: number | null;
  tutorSeferId?: string | null;
};

// Mirrors the bot's /search query (bot/src/search.ts), so both show the same offers.
// Offers from businesses that are waiting for approval, rejected or have left are hidden.
export async function searchOffers(f: OfferFilters, limit = 20): Promise<OpenOffer[]> {
  const { rows } = await pool.query<OpenOffer>(
    `SELECT t.id, t.title, t.subject, t.subjects, t."gradeLevels", t."subCity", t."locationDetail",
            t."sessionsPerWeek", t."salaryUnit", t."salaryAmountEtb", t."monthlySalaryEtb",
            t."preferredTutorGender", t.requirements, t."postedAt", o.name AS "agencyName", t."seferId"
     FROM "TutoringOffer" t
     JOIN "Organization" o ON o.id = t."organizationId"
     WHERE t.status = 'OPEN'
       AND o.status IN ('ACTIVE', 'TRIAL')
       AND ${canSeeOfferSql('t', '$6::bigint')}
       AND (cardinality($1::text[]) = 0 OR t."gradeLevels" && $1::text[])
       AND (cardinality($2::text[]) = 0 OR t."subCity" = ANY($2::text[]))
       AND ($3::text IS NULL OR t."preferredTutorGender" IS NULL OR t."preferredTutorGender" = $3::text)
       -- When a tutor selected a sefer, only that sefer and explicitly adjacent sefers are eligible.
       AND (
         $7::text IS NULL
         OR t."seferId" = $7::text
         OR EXISTS (
           SELECT 1 FROM "SeferNeighbour" n
           WHERE n."seferId" = $7::text AND n."neighbourId" = t."seferId"
         )
       )
       -- Never show a tutor an offer that asks for the other gender, whatever the filter says.
       AND (
         t."preferredTutorGender" IS NULL
         OR t."preferredTutorGender" = 'ANY'
         OR t."preferredTutorGender" = $5::text
       )
       -- Sefers the tutor marked "Too far" stay hidden for good.
       AND NOT EXISTS (
         SELECT 1 FROM "SeferExclusion" x
         JOIN "TelegramSubscriber" ts ON ts.id = x."subscriberId"
         WHERE ts."telegramId" = $6::bigint
           AND x."seferId" = t."seferId"
           AND x.kind = 'TOO_FAR'
       )
     ORDER BY
       CASE WHEN $7::text IS NOT NULL AND t."seferId" = $7::text THEN 2
            WHEN $7::text IS NOT NULL AND EXISTS (
              SELECT 1 FROM "SeferNeighbour" n WHERE n."seferId" = $7::text AND n."neighbourId" = t."seferId"
            ) THEN 1 ELSE 0 END DESC,
       t."postedAt" DESC
     LIMIT $4`,
    [f.grades, f.areas, f.gender, limit, f.tutorGender, f.tutorTelegramId ?? null, f.tutorSeferId ?? null],
  );
  return rows;
}
