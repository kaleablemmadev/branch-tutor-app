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
  const { rows } = await pool.query<{ agencyTelegramId: string | null; agencyName: string; tutorName: string }>(
    `UPDATE "ParentTutorShare" ps
     SET "responseStatus" = $2, "responseNote" = $3, "respondedAt" = now()
     FROM "ParentRequest" r
     JOIN "Parent" p ON p.id = r."parentId"
     JOIN "Assignment" a ON a.id = ps."assignmentId"
     JOIN "Organization" o ON o.id = a."organizationId"
     JOIN "TelegramSubscriber" s ON s.id = ps."subscriberId"
     WHERE ps."tokenHash" = $1 AND ps."requestId" = r.id
       AND ps."revokedAt" IS NULL AND ps."expiresAt" > now()
       AND ps."responseStatus" = 'PENDING'
     RETURNING o."telegramUserId"::text AS "agencyTelegramId", o.name AS "agencyName",
               COALESCE(s."firstName", 'Tutor') AS "tutorName"`,
    [tokenHash, responseStatus, responseNote],
  );
  if (!rows[0]) redirect(`/parent/tutor/${token}?error=expired`);

  const label = responseStatus === 'INTERESTED' ? 'is interested in meeting' : responseStatus === 'NOT_INTERESTED' ? 'is not interested in this tutor' : 'requested more information about';
  if (rows[0].agencyTelegramId) {
    await sendTelegramMessage(Number(rows[0].agencyTelegramId), `Parent response for ${rows[0].tutorName}: the parent ${label} this tutor.${responseNote ? `\\nNote: ${responseNote}` : ''}`);
  }
  redirect(`/parent/tutor/${token}?responded=1`);
}
