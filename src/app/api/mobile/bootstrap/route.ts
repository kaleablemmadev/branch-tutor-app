import { withApiErrorHandling } from '@/lib/api-handler';
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { getAccount } from '@/lib/account';
import { getTutorProfile, searchOffers } from '@/lib/tutors';
import { pool } from '@/lib/db';

// A compact, read-only API contract for the native client.
// Every dataset is scoped to the authenticated Telegram account.
export const GET = withApiErrorHandling(async () => {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'signin' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  }

  const telegramId = Number(session.telegramId);
  const account = await getAccount(session.telegramId);
  const roles: string[] = [];
  if (account.tutor) roles.push('tutor');
  if (account.business) roles.push('business');
  if (account.isParent) roles.push('parent');
  if (process.env.ADMIN_TELEGRAM_ID && Number(process.env.ADMIN_TELEGRAM_ID) === telegramId) roles.push('admin');

  let tutor: Record<string, unknown> | null = null;
  if (account.tutor) {
    const profile = await getTutorProfile(telegramId);
    if (profile) {
      const [statsResult, offers] = await Promise.all([
        pool.query<{ applications: number; saved: number; availableDays: number; appliedIds: string[]; savedIds: string[] }>(
          `WITH tutor AS MATERIALIZED (
             SELECT id FROM "TelegramSubscriber" WHERE "telegramId" = $1 LIMIT 1
           )
           SELECT
             (SELECT count(*)::int FROM "OfferApplication" a JOIN tutor t ON t.id = a."subscriberId") AS applications,
             (SELECT count(*)::int FROM "SavedOffer" f JOIN tutor t ON t.id = f."subscriberId") AS saved,
             (SELECT count(*)::int FROM "TutorAvailability" av JOIN tutor t ON t.id = av."subscriberId") AS "availableDays",
             COALESCE((SELECT array_agg(a."offerId") FROM "OfferApplication" a JOIN tutor t ON t.id = a."subscriberId"), ARRAY[]::text[]) AS "appliedIds",
             COALESCE((SELECT array_agg(f."offerId") FROM "SavedOffer" f JOIN tutor t ON t.id = f."subscriberId"), ARRAY[]::text[]) AS "savedIds"`,
          [telegramId],
        ),
        searchOffers({
          grades: [],
          areas: [],
          gender: null,
          tutorGender: profile.gender,
          tutorTelegramId: telegramId,
          tutorSeferId: profile.seferId,
        }, 50),
      ]);
      const stats = statsResult.rows[0];
      tutor = {
        profile: {
          firstName: profile.firstName,
          subCity: profile.subCity,
          grades: profile.grades,
          subjects: profile.subjects,
          gender: profile.gender,
          phoneNumber: profile.phoneNumber,
          seferName: profile.seferName,
        },
        stats,
        offers: offers.map((offer) => ({
          id: offer.id,
          title: offer.title,
          agencyName: offer.agencyName,
          subCity: offer.subCity,
          locationDetail: offer.locationDetail,
          gradeLevels: offer.gradeLevels,
          subjects: offer.subjects,
          sessionsPerWeek: offer.sessionsPerWeek,
          salaryUnit: offer.salaryUnit,
          salaryAmountEtb: offer.salaryAmountEtb,
          monthlySalaryEtb: offer.monthlySalaryEtb,
          requirements: offer.requirements,
          postedAt: offer.postedAt,
        })),
      };
    }
  }

  let business: Record<string, unknown> | null = null;
  if (account.business) {
    const { rows } = await pool.query<{
      id: string; title: string; status: string; subCity: string; postedAt: Date; applicants: number;
    }>(
      `SELECT t.id, t.title, t.status, t."subCity", t."postedAt",
              ((SELECT count(*)::int FROM "OfferApplication" a WHERE a."offerId" = t.id) +
               (SELECT count(*)::int FROM "ExternalTutorApplication" a WHERE a."offerId" = t.id)) AS applicants
       FROM "TutoringOffer" t
       WHERE t."organizationId" = $1
       ORDER BY t."postedAt" DESC LIMIT 50`,
      [account.business.organizationId],
    );
    business = {
      organization: {
        name: account.business.name,
        status: account.business.status,
        isOwner: account.business.isOwner,
        permissions: account.business.permissions,
      },
      offers: rows,
      stats: {
        total: rows.length,
        open: rows.filter((row) => row.status === 'OPEN').length,
        applicants: rows.reduce((sum, row) => sum + Number(row.applicants), 0),
      },
    };
  }

  let parent: Record<string, unknown> | null = null;
  if (account.isParent) {
    const { rows: parentRows } = await pool.query<{ id: string }>(
      `SELECT id FROM "Parent" WHERE "telegramId" = $1 LIMIT 1`,
      [telegramId],
    );
    if (parentRows[0]) {
      const { rows } = await pool.query<{
        id: string; childName: string | null; gradeLevel: string; subCity: string;
        status: string; sessionsPerWeek: number; budgetEtb: number | null; createdAt: Date;
      }>(
        `SELECT r.id, COALESCE(c.name, r."childName") AS "childName", r."gradeLevel",
                r."subCity", r.status, r."sessionsPerWeek", r."budgetEtb", r."createdAt"
         FROM "ParentRequest" r
         LEFT JOIN "ParentChild" c ON c.id = r."childId" AND c."parentId" = r."parentId"
         WHERE r."parentId" = $1
         ORDER BY r."createdAt" DESC LIMIT 50`,
        [parentRows[0].id],
      );
      parent = {
        requests: rows,
        stats: {
          total: rows.length,
          open: rows.filter((row) => row.status === 'OPEN').length,
          closed: rows.filter((row) => row.status === 'CLOSED').length,
        },
      };
    }
  }

  return NextResponse.json({
    user: {
      displayName: (tutor as { profile?: { firstName?: string | null } } | null)?.profile?.firstName
        ?? account.business?.name
        ?? 'Branch Tutor member',
      roles,
    },
    tutor,
    business,
    parent,
    admin: roles.includes('admin'),
  }, { headers: { 'Cache-Control': 'no-store' } });
}, 'bootstrap');