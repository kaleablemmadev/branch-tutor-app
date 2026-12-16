import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { getBusinessAccess } from '@/lib/business-access';
import { pool } from '@/lib/db';

export const GET = withApiErrorHandling(async () => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const access = await getBusinessAccess(session.telegramId);
  if (!access || !access.permissions.includes('applicants:view')) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const { rows: assignments } = await pool.query<{
    assignmentId: string; requestId: string; gradeLevel: string; subCity: string; locationDetail: string | null;
    weakSubjects: string | null; sessionsPerWeek: number; budgetEtb: number | null; preferredTutorGender: string | null;
    status: string; sentAt: Date;
  }>(
    `SELECT a.id AS "assignmentId", r.id AS "requestId", r."gradeLevel", r."subCity", r."locationDetail",
            r."weakSubjects", r."sessionsPerWeek", r."budgetEtb", r."preferredTutorGender", a.status, a."sentAt"
     FROM "Assignment" a JOIN "ParentRequest" r ON r.id = a."requestId"
     WHERE a."organizationId" = $1 AND a.status IN ('ACCEPTED','PAID','PLACED')
     ORDER BY a."sentAt" DESC LIMIT 50`,
    [access.organizationId],
  );
  if (!assignments.length) return NextResponse.json({ assignments: [], canManage: access.permissions.includes('applicants:manage') });
  const subCities = [...new Set(assignments.map((a) => a.subCity))];
  const { rows: tutors } = await pool.query<{
    id: string; name: string; subCity: string | null; grades: string[]; subjects: string[]; gender: string | null;
  }>(
    `SELECT s.id, COALESCE(s."firstName", 'Tutor') AS name, s."subCity", s.grades, s.subjects, s.gender
     FROM "TelegramSubscriber" s
     WHERE s.status = 'ACTIVE' AND s."subCity" = ANY($1::text[])
     ORDER BY s."firstName" NULLS LAST LIMIT 300`,
    [subCities],
  );
  const ids = assignments.map((a) => a.assignmentId);
  const { rows: shares } = await pool.query<{
    id: string; assignmentId: string; subscriberId: string; tutorName: string; responseStatus: string;
    responseNote: string | null; respondedAt: Date | null; expiresAt: Date; revokedAt: Date | null;
  }>(
    `SELECT ps.id, ps."assignmentId", ps."subscriberId", COALESCE(s."firstName", 'Tutor') AS "tutorName",
            ps."responseStatus", ps."responseNote", ps."respondedAt", ps."expiresAt", ps."revokedAt"
     FROM "ParentTutorShare" ps JOIN "TelegramSubscriber" s ON s.id = ps."subscriberId"
     WHERE ps."assignmentId" = ANY($1::text[]) ORDER BY ps."createdAt" DESC`,
    [ids],
  );
  const result = assignments.map((assignment) => {
    const requestedSubjects = (assignment.weakSubjects ?? '').split(/[,;\n]/).map((v) => v.trim().toLocaleLowerCase()).filter(Boolean);
    const rankedTutors = tutors
      .filter((tutor) => tutor.subCity === assignment.subCity && tutor.grades.includes(assignment.gradeLevel))
      .map((tutor) => {
        const tutorSubjects = tutor.subjects.map((v) => v.toLocaleLowerCase());
        const matched = requestedSubjects.filter((subject) => tutorSubjects.some((candidate) => candidate === subject || candidate.includes(subject) || subject.includes(candidate)));
        const genderMatches = !assignment.preferredTutorGender || assignment.preferredTutorGender === 'ANY' || tutor.gender === assignment.preferredTutorGender;
        return {
          ...tutor,
          matchScore: matched.length * 2 + (genderMatches ? 1 : 0),
          matchSummary: [requestedSubjects.length ? matched.length + '/' + requestedSubjects.length + ' subject matches' : 'subjects not specified', genderMatches ? 'gender matches' : 'gender differs'].join(' · '),
        };
      })
      .sort((a, b) => b.matchScore - a.matchScore || a.name.localeCompare(b.name))
      .slice(0, 30);
    return { ...assignment, tutors: rankedTutors, shares: shares.filter((share) => share.assignmentId === assignment.assignmentId) };
  });
  return NextResponse.json({ assignments: result, canManage: access.permissions.includes('applicants:manage') }, { headers: { 'Cache-Control': 'no-store' } });
}, 'mobile-business-parent-requests');
