'use server';

import { createHash } from 'node:crypto';
import { redirect } from 'next/navigation';
import { pool } from '@/lib/db';
import { sendTelegramMessage } from '@/lib/telegram';

export async function respondToTutorIntroduction(formData: FormData) {
  const token = String(formData.get('token') ?? '').trim();
  const responseStatus = String(formData.get('responseStatus') ?? '');
  const responseNote = String(formData.get('responseNote') ?? '').trim().slice(0, 500) || null;
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token) || !['INTERESTED','NOT_INTERESTED','MORE_INFO'].includes(responseStatus)) redirect('/');

  const tokenHash = createHash('sha256').update(token).digest('hex');
  const { rows } = await pool.query<{
    agencyTelegramId: string | null; agencyUsername: string | null; agencyName: string; organizationId: string;
    tutorName: string; tutorTelegramId: string; parentAuditRef: string; requestId: string;
  }>(
    `UPDATE "ParentTutorShare" ps
     SET "responseStatus" = $2, "responseNote" = $3, "respondedAt" = now()
     FROM "ParentRequest" r, "Parent" p, "Assignment" a, "Organization" o, "TelegramSubscriber" s
     WHERE ps."tokenHash" = $1 AND ps."requestId" = r.id AND p.id = r."parentId"
       AND a.id = ps."assignmentId" AND o.id = a."organizationId" AND s.id = ps."subscriberId"
       AND ps."revokedAt" IS NULL AND ps."expiresAt" > now()
       AND ps."responseStatus" = 'PENDING'
     RETURNING o."telegramUserId"::text AS "agencyTelegramId", o."telegramUsername" AS "agencyUsername", o.name AS "agencyName",
               a."organizationId" AS "organizationId",
               COALESCE(s."firstName", 'Tutor') AS "tutorName", s."telegramId"::text AS "tutorTelegramId",
               p."auditRef"::text AS "parentAuditRef", ps."requestId"`,
    [tokenHash, responseStatus, responseNote],
  );
  if (!rows[0]) redirect(`/parent/tutor/${token}?error=expired`);

  await pool.query(
    `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType", "entityRef")
     VALUES ($1::uuid, 'PARENT', $2, 'PARENT_REQUEST', $3)`,
    [rows[0].parentAuditRef, `TUTOR_INTRODUCTION_${responseStatus}`, rows[0].requestId],
  );

  const label = responseStatus === 'INTERESTED' ? 'is interested in meeting' : responseStatus === 'NOT_INTERESTED' ? 'is not interested in this tutor' : 'requested more information about';
  const agencyMessage = `Parent response for ${rows[0].tutorName}: the parent ${label} this tutor.${responseNote ? `\nNote: ${responseNote}` : ''}`;
  if (rows[0].agencyTelegramId) {
    await sendTelegramMessage(Number(rows[0].agencyTelegramId), agencyMessage)
      .catch((error) => console.error('Could not notify agency owner about parent response:', error));
  }
  const { rows: managers } = await pool.query<{ telegramId: string }>(
    `SELECT "telegramUserId"::text AS "telegramId"
     FROM "OrganizationMember"
     WHERE "organizationId" = $1 AND "revokedAt" IS NULL
       AND "telegramUserId"::text <> COALESCE($2, '')
       AND 'applicants:manage' = ANY(permissions)`,
    [rows[0].organizationId, rows[0].agencyTelegramId],
  );
  await Promise.all(managers.map((manager) =>
    sendTelegramMessage(Number(manager.telegramId), agencyMessage)
      .catch((error) => console.error('Could not notify agency manager about parent response:', error)),
  ));
  if (responseStatus === 'INTERESTED' || responseStatus === 'MORE_INFO') {
    const tutorMessage = responseStatus === 'INTERESTED'
      ? `A parent is interested in your tutor profile for a ${rows[0].agencyName} introduction. The agency will coordinate any next steps with you.`
      : `A parent requested more information about your tutor profile shared by ${rows[0].agencyName}. The agency will coordinate any follow-up with you.`;
    await sendTelegramMessage(Number(rows[0].tutorTelegramId), tutorMessage);
  }
  redirect(`/parent/tutor/${token}?responded=1`);
}
