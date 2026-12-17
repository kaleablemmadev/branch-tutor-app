import 'server-only';
import { pool } from '@/lib/db';
import { getBusinessAccess } from '@/lib/business-access';

// Shared by the website and the mobile app. The caller checks the "DELETE" confirmation and clears the session.

export async function deleteParentAccount(telegramId: number): Promise<{ ok: true } | { ok: false; error: 'notfound' }> {
  const { rows } = await pool.query<{ id: string; auditRef: string }>(
    `SELECT id, "auditRef" FROM "Parent" WHERE "telegramId" = $1`,
    [telegramId],
  );
  const parent = rows[0];
  if (!parent) return { ok: false, error: 'notfound' };

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT id FROM "Parent" WHERE id = $1 FOR UPDATE`, [parent.id]);
    await client.query(`DELETE FROM "Feedback" WHERE "fromTelegramId" = $1 AND role <> 'AGENCY'`, [telegramId]);
    await client.query(
      `DELETE FROM "ParentRequest" pr
       WHERE pr."parentId" = $1
         AND NOT EXISTS (SELECT 1 FROM "Assignment" a WHERE a."requestId" = pr.id)`,
      [parent.id],
    );
    // Placement-linked requests keep only non-identifying context.
    await client.query(
      `UPDATE "ParentRequest"
       SET "parentId" = NULL, "subCity" = 'Removed', "locationDetail" = NULL, "weakSubjects" = NULL,
           "budgetEtb" = NULL, "preferredTutorGender" = NULL, notes = NULL
       WHERE "parentId" = $1
         AND EXISTS (SELECT 1 FROM "Assignment" a WHERE a."requestId" = "ParentRequest".id)`,
      [parent.id],
    );
    await client.query(
      `INSERT INTO "AuditEvent" ("actorRef", "actorType", action, "entityType") VALUES ($1, 'PARENT', 'ACCOUNT_LEFT', 'PARENT')`,
      [parent.auditRef],
    );
    await client.query(`DELETE FROM "Parent" WHERE id = $1`, [parent.id]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
  return { ok: true };
}

// Owners only, and only when the business has no offers, placements or subscriptions.
export async function deleteBusinessNow(telegramId: number): Promise<{ ok: true } | { ok: false; error: 'owner' | 'history' }> {
  const access = await getBusinessAccess(telegramId);
  if (!access || !access.isOwner) return { ok: false, error: 'owner' };

  const { rows } = await pool.query<{ offers: number; placements: number; subscriptions: number }>(
    `SELECT
       (SELECT count(*)::int FROM "TutoringOffer" WHERE "organizationId" = $1) AS offers,
       (SELECT count(*)::int FROM "Assignment" WHERE "organizationId" = $1) AS placements,
       (SELECT count(*)::int FROM "Subscription" WHERE "organizationId" = $1) AS subscriptions`,
    [access.organizationId],
  );
  const h = rows[0];
  if (!h || h.offers + h.placements + h.subscriptions > 0) return { ok: false, error: 'history' };

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`DELETE FROM "OrganizationMember" WHERE "organizationId" = $1`, [access.organizationId]);
    await client.query(`DELETE FROM "SignupChat" WHERE "telegramId" = $1`, [telegramId]);
    await client.query(`DELETE FROM "BusinessSignup" WHERE "telegramId" = $1`, [telegramId]);
    await client.query(`DELETE FROM "Organization" WHERE id = $1`, [access.organizationId]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
  return { ok: true };
}
