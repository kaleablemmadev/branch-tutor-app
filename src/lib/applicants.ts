import 'server-only';
import { pool } from './db';

export type ApplicantDoc = { kind: string; blobPath: string; mimeType: string | null };

export type Applicant = {
  tutorId: string;
  name: string;
  subCity: string | null;
  seferName: string | null;
  grades: string[];
  subjects: string[];
  gender: string | null;
  phone: string | null;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN';
  pipelineStage: 'NEW' | 'REVIEWING' | 'SHORTLISTED' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN';
  appliedAt: Date;
  phoneRevealedAt: Date | null;
  documents: ApplicantDoc[];
  ownerNote: string | null;
  tutorReply: string | null;
  tutorConfirmedAt: Date | null;
  ownerConfirmedAt: Date | null;
  lastAgencyReminderAt: Date | null;
  availability: { dayOfWeek: number; startTime: string; endTime: string }[];
};

const SELECT = `
  SELECT s."telegramId"::text AS "tutorId", COALESCE(s."firstName", 'Tutor') AS name,
         s."subCity", sf.name AS "seferName", s.grades, s.subjects, s.gender, s."phoneNumber" AS phone,
         a.status, a."pipelineStage", a."appliedAt", a."phoneRevealedAt", a."ownerNote",
         reply."tutorReply",
         p."tutorConfirmedAt", p."ownerConfirmedAt",
         (SELECT max(e."createdAt") FROM "AuditEvent" e
          WHERE e.action = 'PLACEMENT_REMINDER_SENT_BY_AGENCY'
            AND e.metadata->>'offerId' = a."offerId"
            AND e.metadata->>'targetTutorTelegramId' = s."telegramId"::text) AS "lastAgencyReminderAt",
         COALESCE((SELECT json_agg(json_build_object('dayOfWeek', av."dayOfWeek", 'startTime', to_char(av."startTime", 'HH24:MI'), 'endTime', to_char(av."endTime", 'HH24:MI')) ORDER BY av."dayOfWeek")
                   FROM "TutorAvailability" av WHERE av."subscriberId" = s.id), '[]') AS availability,
         COALESCE((SELECT json_agg(json_build_object('kind', d.kind, 'blobPath', d."blobPath", 'mimeType', d."mimeType")
                   ORDER BY d.kind)
                   FROM "TutorDocument" d WHERE d."subscriberId" = s.id AND d."deletedAt" IS NULL), '[]') AS documents
  FROM "OfferApplication" a
  JOIN "TelegramSubscriber" s ON s.id = a."subscriberId"
  JOIN "TutoringOffer" t ON t.id = a."offerId"
  JOIN "Organization" o ON o.id = t."organizationId"
  LEFT JOIN "Sefer" sf ON sf.id = s."seferId"
  LEFT JOIN "PlacementOutcome" p ON p."subscriberId" = s.id AND p."offerId" = a."offerId"
  LEFT JOIN LATERAL (
    SELECT e.metadata->>'reply' AS "tutorReply"
    FROM "AuditEvent" e
    WHERE e.action = 'APPLICANT_NOTE_REPLIED_BY_TUTOR'
      AND e.metadata->>'offerId' = a."offerId"
      AND e.metadata->>'tutorTelegramId' = s."telegramId"::text
      AND e.metadata->>'noteAtReply' = a."ownerNote"
    ORDER BY e."createdAt" DESC LIMIT 1
  ) reply ON true`;

// Applicants for one offer, only if the signed-in user has applicant-view access.
export async function listApplicants(offerId: string, ownerTelegramId: number): Promise<Applicant[]> {
  const { rows } = await pool.query(
    `${SELECT} WHERE a."offerId" = $1 AND (o."telegramUserId" = $2 OR EXISTS (SELECT 1 FROM "OrganizationMember" m WHERE m."organizationId" = o.id AND m."telegramUserId" = $2 AND m."revokedAt" IS NULL AND m.permissions && ARRAY['applicants:view','applicants:manage']::text[])) ORDER BY a."appliedAt" DESC`,
    [offerId, ownerTelegramId],
  );
  return rows.map(toApplicant);
}

export async function getApplicant(offerId: string, tutorId: string, ownerTelegramId: number): Promise<Applicant | null> {
  const { rows } = await pool.query(
    `${SELECT} WHERE a."offerId" = $1 AND s."telegramId" = $2 AND (o."telegramUserId" = $3 OR EXISTS (SELECT 1 FROM "OrganizationMember" m WHERE m."organizationId" = o.id AND m."telegramUserId" = $3 AND m."revokedAt" IS NULL AND m.permissions && ARRAY['applicants:view','applicants:manage']::text[]))`,
    [offerId, Number(tutorId), ownerTelegramId],
  );
  return rows[0] ? toApplicant(rows[0]) : null;
}

// Phone numbers are shown only after both sides accepted.
function toApplicant(r: Record<string, unknown>): Applicant {
  const revealed = r.status === 'ACCEPTED' && r.phoneRevealedAt != null;
  return {
    tutorId: String(r.tutorId),
    name: String(r.name),
    subCity: (r.subCity as string | null) ?? null,
    seferName: (r.seferName as string | null) ?? null,
    grades: (r.grades as string[]) ?? [],
    subjects: (r.subjects as string[]) ?? [],
    gender: (r.gender as string | null) ?? null,
    phone: revealed ? ((r.phone as string | null) ?? null) : null,
    status: r.status as Applicant['status'],
    pipelineStage: (r.pipelineStage as Applicant['pipelineStage']) ?? (r.status === 'ACCEPTED' || r.status === 'REJECTED' ? r.status : 'NEW'),
    appliedAt: r.appliedAt as Date,
    phoneRevealedAt: (r.phoneRevealedAt as Date | null) ?? null,
    documents: (r.documents as ApplicantDoc[]) ?? [],
    ownerNote: (r.ownerNote as string | null) ?? null,
    tutorReply: (r.tutorReply as string | null) ?? null,
    tutorConfirmedAt: (r.tutorConfirmedAt as Date | null) ?? null,
    ownerConfirmedAt: (r.ownerConfirmedAt as Date | null) ?? null,
    lastAgencyReminderAt: (r.lastAgencyReminderAt as Date | null) ?? null,
    availability: (r.availability as Applicant['availability']) ?? [],
  };
}

export const DOC_LABEL: Record<string, string> = {
  TRANSCRIPT_9_12: 'Transcript (grades 9–12)',
  MATRIC_8: '8th matric result',
  MATRIC_12: '12th matric result',
  PHOTO: 'Profile photo',
};
