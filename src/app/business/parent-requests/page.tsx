import { connection } from 'next/server';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Users } from 'lucide-react';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { getBusinessAccess } from '@/lib/business-access';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import ParentTutorShareManager from './ParentTutorShareManager';

type AssignmentRow = {
  assignmentId: string; requestId: string; gradeLevel: string; subCity: string;
  locationDetail: string | null; weakSubjects: string | null; sessionsPerWeek: number;
  budgetEtb: number | null; preferredTutorGender: string | null; status: string; sentAt: Date; replacementOfRequestId: string | null;
};
type TutorRow = { id: string; name: string; subCity: string | null; grades: string[]; subjects: string[]; gender: string | null; matchSummary: string; matchScore: number };
type ShareRow = { id: string; assignmentId: string; subscriberId: string; tutorName: string; responseStatus: string; responseNote: string | null; respondedAt: Date | null; expiresAt: Date; revokedAt: Date | null };
type FeedbackRow = { assignmentId: string; rating: number; category: string; comment: string | null; createdAt: Date };

async function BusinessParentRequestsContent({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; response?: string }> }) {
  await connection();
  const session = await getSession();
  if (!session) redirect('/signin?next=/business/parent-requests');
  const params = await searchParams;
  const searchTerm = String(params.q ?? '').trim().slice(0, 80);
  const allowedStatuses = ['ACCEPTED', 'PAID', 'PLACED'];
  const statusFilter = allowedStatuses.includes(params.status ?? '') ? params.status! : 'ALL';
  const allowedResponses = ['PENDING', 'INTERESTED', 'MORE_INFO', 'NOT_INTERESTED', 'NOT_SHARED'];
  const responseFilter = allowedResponses.includes(params.response ?? '') ? params.response! : 'ALL';
  const access = await getBusinessAccess(session.telegramId);
  if (!access || !access.permissions.includes('applicants:view')) redirect('/business');

  const { rows: statusRows } = await pool.query<{ status: string; count: number }>(
    `SELECT status, count(*)::int AS count FROM "Assignment"
     WHERE "organizationId" = $1 AND status IN ('ACCEPTED','PAID','PLACED')
     GROUP BY status`,
    [access.organizationId],
  );
  const statusCounts = Object.fromEntries(statusRows.map((row) => [row.status, row.count]));
  const statusHref = (status: string) => `/business/parent-requests?status=${status}&response=${responseFilter}&q=${encodeURIComponent(searchTerm)}`;

  const { rows: assignments } = await pool.query<AssignmentRow>(
    `SELECT a.id AS "assignmentId", r.id AS "requestId", r."gradeLevel", r."subCity",
            r."locationDetail", r."weakSubjects", r."sessionsPerWeek", r."budgetEtb", r."preferredTutorGender", r."replacementOfRequestId",
            a.status, a."sentAt"
     FROM "Assignment" a
     JOIN "ParentRequest" r ON r.id = a."requestId"
     WHERE a."organizationId" = $1 AND a.status IN ('ACCEPTED','PAID','PLACED')
       AND ($2 = 'ALL' OR a.status = $2)
       AND ($3 = '' OR r."gradeLevel" ILIKE '%' || $3 || '%' OR r."subCity" ILIKE '%' || $3 || '%'
            OR COALESCE(r."locationDetail", '') ILIKE '%' || $3 || '%'
            OR COALESCE(r."weakSubjects", '') ILIKE '%' || $3 || '%')
       AND (
         $4 = 'ALL'
         OR ($4 = 'NOT_SHARED' AND NOT EXISTS (SELECT 1 FROM "ParentTutorShare" ps WHERE ps."assignmentId" = a.id))
         OR EXISTS (
           SELECT 1 FROM "ParentTutorShare" ps
           WHERE ps."assignmentId" = a.id AND ps."responseStatus" = $4
             AND ($4 <> 'PENDING' OR (ps."revokedAt" IS NULL AND ps."expiresAt" > now()))
         )
       )
     ORDER BY a."sentAt" DESC LIMIT 50`,
    [access.organizationId, statusFilter, searchTerm, responseFilter],
  );

  const subCities = [...new Set(assignments.map((a) => a.subCity))];
  const { rows: tutors } = subCities.length ? await pool.query<TutorRow>(
    `SELECT s.id, COALESCE(s."firstName", 'Tutor') AS name, s."subCity", s.grades, s.subjects, s.gender
     FROM "TelegramSubscriber" s
     WHERE s.status = 'ACTIVE' AND s."subCity" = ANY($1::text[])
     ORDER BY s."firstName" NULLS LAST LIMIT 300`,
    [subCities],
  ) : { rows: [] as TutorRow[] };

  const rankedTutorsByAssignment = new Map(assignments.map((assignment) => {
    const requestedSubjects = (assignment.weakSubjects ?? '')
      .split(/[,;\n]/)
      .map((subject) => subject.trim().toLocaleLowerCase())
      .filter(Boolean);
    const ranked = tutors
      .filter((tutor) => tutor.subCity === assignment.subCity && tutor.grades.includes(assignment.gradeLevel))
      .map((tutor) => {
        const tutorSubjects = tutor.subjects.map((subject) => subject.toLocaleLowerCase());
        const matchedSubjects = requestedSubjects.filter((subject) =>
          tutorSubjects.some((tutorSubject) => tutorSubject === subject || tutorSubject.includes(subject) || subject.includes(tutorSubject)),
        );
        const genderMatches = !assignment.preferredTutorGender || assignment.preferredTutorGender === 'ANY' ||
          tutor.gender === assignment.preferredTutorGender;
        const score = matchedSubjects.length * 2 + (genderMatches ? 1 : 0);
        const details = [
          requestedSubjects.length ? `${matchedSubjects.length}/${requestedSubjects.length} subject matches` : 'subjects not specified',
          assignment.preferredTutorGender && assignment.preferredTutorGender !== 'ANY'
            ? (genderMatches ? 'gender matches' : 'gender differs')
            : 'any gender',
        ];
        return { ...tutor, matchScore: score, matchSummary: details.join(' · ') };
      })
      .sort((left, right) => right.matchScore - left.matchScore || left.name.localeCompare(right.name));
    return [assignment.assignmentId, ranked] as const;
  }));
  const assignmentIds = assignments.map((a) => a.assignmentId);
  const { rows: feedback } = assignmentIds.length ? await pool.query<FeedbackRow>(
    `SELECT "assignmentId", rating, category, comment, "createdAt"
     FROM "ParentFeedback" WHERE "assignmentId" = ANY($1::text[])
     ORDER BY "createdAt" DESC`,
    [assignmentIds],
  ) : { rows: [] as FeedbackRow[] };
  const { rows: shares } = assignmentIds.length ? await pool.query<ShareRow>(
    `SELECT ps.id, ps."assignmentId", ps."subscriberId", COALESCE(s."firstName", 'Tutor') AS "tutorName",
            ps."responseStatus", ps."responseNote", ps."respondedAt", ps."expiresAt", ps."revokedAt"
     FROM "ParentTutorShare" ps
     JOIN "TelegramSubscriber" s ON s.id = ps."subscriberId"
     WHERE ps."assignmentId" = ANY($1::text[])
     ORDER BY ps."createdAt" DESC`,
    [assignmentIds],
  ) : { rows: [] as ShareRow[] };

  return (
    <main className="wide space-y-6">
      <Link href="/business" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4"/> Workspace</Link>
      <header className="space-y-2"><p className="text-sm font-medium text-primary">Business workspace</p><h1 className="text-3xl font-semibold tracking-tight">Parent requests</h1><p className="text-sm text-muted-foreground">Introduce suitable tutors to parents using separate, private links.</p></header>
      <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Link href={statusHref('ALL')} aria-current={statusFilter === 'ALL' ? 'page' : undefined} className={`rounded-xl border p-3 transition hover:border-primary/50 ${statusFilter === 'ALL' ? 'border-primary bg-primary/5' : ''}`}>
          <p className="text-xs text-muted-foreground">All active requests</p><p className="mt-1 text-2xl font-semibold tabular-nums">{Object.values(statusCounts).reduce((total, count) => total + Number(count), 0)}</p>
        </Link>
        {([{ key: 'ACCEPTED', label: 'Accepted' }, { key: 'PAID', label: 'Paid' }, { key: 'PLACED', label: 'Placed' }] as const).map((item) => (
          <Link key={item.key} href={statusHref(item.key)} aria-current={statusFilter === item.key ? 'page' : undefined} className={`rounded-xl border p-3 transition hover:border-primary/50 ${statusFilter === item.key ? 'border-primary bg-primary/5' : ''}`}>
            <p className="text-xs text-muted-foreground">{item.label}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{statusCounts[item.key] ?? 0}</p>
          </Link>
        ))}
      </section>
      <form method="get" className="flex flex-col gap-2 rounded-xl border p-3 sm:flex-row">
        <input type="hidden" name="status" value={statusFilter}/>
        <select name="response" defaultValue={responseFilter} aria-label="Filter by parent tutor response" className="h-10 rounded-lg border border-input bg-background px-3 text-sm">
          <option value="ALL">All parent responses</option>
          <option value="NOT_SHARED">Not introduced</option>
          <option value="PENDING">Awaiting parent</option>
          <option value="INTERESTED">Interested</option>
          <option value="MORE_INFO">More information</option>
          <option value="NOT_INTERESTED">Declined</option>
        </select>

        <input type="search" name="q" defaultValue={searchTerm} maxLength={80} placeholder="Search grade, area, location, or subject…" aria-label="Search parent requests" className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm"/>
        <Button type="submit" variant="outline">Search requests</Button>
        {(searchTerm || statusFilter !== 'ALL' || responseFilter !== 'ALL') ? <Button asChild type="button" variant="ghost"><Link href="/business/parent-requests">Clear filters</Link></Button> : null}
      </form>
      {!assignments.length ? <Card><CardContent className="p-8 text-center"><Users className="mx-auto mb-3 h-8 w-8 text-muted-foreground"/><p className="font-medium">No parent requests match this view</p><p className="mt-1 text-sm text-muted-foreground">Try another status or search term, or check back when your agency accepts a request.</p></CardContent></Card> : null}
      <ul className="space-y-4">
        {assignments.map((a) => {
          const matchingTutors = rankedTutorsByAssignment.get(a.assignmentId) ?? [];
          const requestShares = shares.filter((s) => s.assignmentId === a.assignmentId).map((s) => ({ ...s, expiresAt: new Date(s.expiresAt).toISOString(), respondedAt: s.respondedAt ? new Date(s.respondedAt).toISOString() : null, revokedAt: s.revokedAt ? new Date(s.revokedAt).toISOString() : null }));
          return <li key={a.assignmentId}><Card><CardContent className="space-y-4 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{a.gradeLevel} · {a.subCity}</p><p className="text-xs text-muted-foreground">Received {new Date(a.sentAt).toLocaleDateString('en-GB')} · {a.sessionsPerWeek} sessions/week{a.budgetEtb ? ` · ${a.budgetEtb.toLocaleString()} ETB/month` : ''}</p>{a.replacementOfRequestId ? <p className="mt-1 text-xs font-medium text-primary">Replacement request</p> : null}</div><Badge variant={a.status === 'PAID' || a.status === 'PLACED' ? 'success' : 'warning'}>{a.status.toLowerCase()}</Badge></div>
            {a.locationDetail || a.weakSubjects ? <div className="rounded-lg bg-muted/40 p-3 text-sm">{a.locationDetail ? <p>Location: {a.locationDetail}</p> : null}{a.weakSubjects ? <p>Subjects: {a.weakSubjects}</p> : null}</div> : null}
            {feedback.filter((item) => item.assignmentId === a.assignmentId).map((item) => <div key={item.assignmentId} className="rounded-lg border p-3 text-sm"><div className="flex items-center justify-between gap-2"><p className="font-medium">Parent feedback · {item.rating}/5</p><span className="text-xs text-muted-foreground">{item.category.toLowerCase().replace('_',' ')}</span></div>{item.comment ? <p className="mt-2 text-muted-foreground">{item.comment}</p> : null}</div>)}
            <ParentTutorShareManager assignmentId={a.assignmentId} tutors={matchingTutors} initialShares={requestShares} canManage={access.permissions.includes('applicants:manage') && a.status !== 'PLACED'}/>
          </CardContent></Card></li>;
        })}
      </ul>
    </main>
  );
}

export default function BusinessParentRequestsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  return <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}><BusinessParentRequestsContent searchParams={searchParams} /></Suspense>;
}
