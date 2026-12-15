import { connection } from 'next/server';
import { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Save, XCircle } from 'lucide-react';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { GRADES } from '@/lib/curriculum';
import { SUB_CITIES } from '@/lib/areas';
import { SESSION_OPTIONS, BUDGET_MIN, BUDGET_MAX } from '@/lib/parent-rules';
import { updateParentRequest, closeParentRequest, createRequestFromPrevious, createReplacementRequest, submitParentFeedback, reopenParentRequest } from './actions';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { ParentProgressTimeline } from './ProgressTimeline';

async function ParentRequestDetailContent({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; updated?: string; feedback?: string; reopened?: string }> }) {
  await connection();
  const session = await getSession();
  if (!session) redirect('/signin?next=/parent');
  const { id } = await params;
  const query = await searchParams;
  const { rows: parentRows } = await pool.query<{ id: string }>(`SELECT id FROM "Parent" WHERE "telegramId" = $1`, [Number(session.telegramId)]);
  if (!parentRows[0]) redirect('/register/parent');

  const { rows } = await pool.query<{
    id: string; childId: string | null; childName: string | null; gradeLevel: string; subCity: string; locationDetail: string | null;
    weakSubjects: string | null; sessionsPerWeek: number; budgetEtb: number | null;
    preferredTutorGender: string | null; notes: string | null; status: string;
    createdAt: Date; assignmentCount: number; replacementOfRequestId: string | null;
  }>(
    `SELECT r.id, r."childId", COALESCE(c.name, r."childName") AS "childName", r."gradeLevel", r."subCity", r."locationDetail", r."weakSubjects",
            r."sessionsPerWeek", r."budgetEtb", r."preferredTutorGender", r.notes,
            r.status, r."createdAt", r."replacementOfRequestId",
            (SELECT count(*)::int FROM "Assignment" a WHERE a."requestId" = r.id) AS "assignmentCount"
     FROM "ParentRequest" r
     LEFT JOIN "ParentChild" c ON c.id = r."childId" AND c."parentId" = r."parentId"
     WHERE r.id = $1 AND r."parentId" = $2`,
    [id, parentRows[0].id],
  );
  const request = rows[0];
  if (!request) notFound();
  const editable = request.status === 'OPEN' && request.assignmentCount === 0;
  const { rows: agencies } = await pool.query<{
    id: string; name: string; status: string; sentAt: Date; acceptedAt: Date | null;
    paidAt: Date | null; placedAt: Date | null; averageRating: number | null;
    reviewCount: number; completedPlacements: number;
  }>(
    `SELECT a.id, o.name, a.status, a."sentAt", a."acceptedAt", a."paidAt", a."placedAt",
            stats."averageRating", stats."reviewCount", stats."completedPlacements"
     FROM "Assignment" a
     JOIN "Organization" o ON o.id = a."organizationId"
     LEFT JOIN LATERAL (
       SELECT round(avg(f.rating)::numeric, 1)::float8 AS "averageRating",
              count(f.id)::int AS "reviewCount",
              (SELECT count(*)::int FROM "Assignment" completed
               WHERE completed."organizationId" = a."organizationId" AND completed.status = 'PLACED') AS "completedPlacements"
       FROM "ParentFeedback" f
       JOIN "Assignment" reviewed ON reviewed.id = f."assignmentId"
       WHERE reviewed."organizationId" = a."organizationId"
     ) stats ON true
     WHERE a."requestId" = $1 ORDER BY a."sentAt" DESC`,
    [id],
  );
  const agencyCounts = {
    sent: agencies.filter((agency) => agency.status === 'SENT').length,
    accepted: agencies.filter((agency) => agency.status === 'ACCEPTED').length,
    paid: agencies.filter((agency) => agency.status === 'PAID').length,
    placed: agencies.filter((agency) => agency.status === 'PLACED').length,
  };
  const assignmentLabel = (a: typeof agencies[number]) => a.status === 'PLACED' ? 'Tutor placement recorded' : a.status === 'PAID' ? 'Payment confirmed; agency is arranging a tutor' : a.status === 'ACCEPTED' ? 'Agency accepted your request' : a.status === 'SENT' ? 'Request sent; awaiting agency response' : a.status.toLowerCase();
  const { rows: feedbackRows } = await pool.query<{ assignmentId: string; rating: number; category: string; comment: string | null }>(
    `SELECT "assignmentId", rating, category, comment FROM "ParentFeedback"
     WHERE "parentId" = $1 AND "requestId" = $2`,
    [parentRows[0].id, id],
  );
  const feedbackByAssignment = new Map(feedbackRows.map((feedback) => [feedback.assignmentId, feedback]));
  const { rows: tutorIntroductions } = await pool.query<{
    id: string; tutorName: string; subCity: string | null; grades: string[]; subjects: string[];
    gender: string | null; responseStatus: string; responseNote: string | null; expiresAt: Date; revokedAt: Date | null; respondedAt: Date | null;
  }>(
    `SELECT ps.id, COALESCE(s."firstName", 'Tutor') AS "tutorName", s."subCity",
            s.grades, s.subjects, s.gender, ps."responseStatus", ps."responseNote", ps."expiresAt",
            ps."revokedAt", ps."respondedAt"
     FROM "ParentTutorShare" ps
     JOIN "TelegramSubscriber" s ON s.id = ps."subscriberId"
     WHERE ps."requestId" = $1
     ORDER BY ps."createdAt" DESC LIMIT 30`,
    [id],
  );

  return (
    <main className="space-y-6">
      <Link href="/parent" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> All requests</Link>
      <header className="space-y-2"><p className="text-sm font-medium text-primary">Parent request</p><div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-semibold tracking-tight">{request.childName ? request.childName + " · " : ""}{request.gradeLevel} · {request.subCity}</h1><Badge variant={request.status === 'OPEN' ? 'success' : 'secondary'}>{request.status.toLowerCase()}</Badge></div><p className="text-sm text-muted-foreground">Created {new Date(request.createdAt).toLocaleDateString('en-GB')}{request.replacementOfRequestId ? ' · Replacement request' : ''}</p></header>
      {query.reopened === '1' ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Your request is open again and available for agency matching.</p> : null}
      {query.updated === '1' ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Your request was updated.</p> : null}
      {query.feedback === '1' ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Thank you. Your feedback was saved.</p> : null}
      {query.error === 'feedback' || query.error === 'feedback_locked' ? <p role="alert" className="rounded-xl border border-amber-200 p-3 text-sm">Feedback could not be saved. Confirm that the placement is complete and try again.</p> : null}
      {query.error === 'replacement' ? <p role="alert" className="rounded-xl border border-amber-200 p-3 text-sm">A replacement request is available only after a tutor placement has been recorded.</p> : null}
      {query.error === 'locked' ? <p role="alert" className="rounded-xl border border-amber-200 p-3 text-sm">This request can no longer be edited because an agency has started processing it.</p> : null}
      {query.error === 'reopen' ? <p role="alert" className="rounded-xl border border-amber-200 p-3 text-sm">This request could not be reopened. It may have an agency assignment.</p> : null}
      {query.error === 'close' ? <p role="alert" className="rounded-xl border border-amber-200 p-3 text-sm">This request cannot be closed in its current state.</p> : null}
      {query.error === 'invalid' ? <p role="alert" className="rounded-xl border border-rose-200 p-3 text-sm">Please check the information you entered.</p> : null}
      <Card><CardContent className="space-y-4 p-5">
        <div><h2 className="font-semibold">Agency responses</h2><p className="text-sm text-muted-foreground">Track how many agencies have received, accepted, been paid, or completed placement for this request.</p></div>
        <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {([{ label: 'Sent', count: agencyCounts.sent }, { label: 'Accepted', count: agencyCounts.accepted }, { label: 'Paid', count: agencyCounts.paid }, { label: 'Placed', count: agencyCounts.placed }] as const).map((item) => <div key={item.label} className="rounded-lg bg-muted/50 p-3"><p className="text-xs text-muted-foreground">{item.label}</p><p className="mt-1 text-xl font-semibold tabular-nums">{item.count}</p></div>)}
        </section>
        {agencies.length ? <ul className="divide-y">{agencies.map((a) => <li key={a.id} className="space-y-1 py-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{a.name}</p><Badge variant={a.status === 'PLACED' ? 'success' : a.status === 'SENT' ? 'warning' : 'secondary'}>{a.status.toLowerCase()}</Badge></div><p className="text-sm text-muted-foreground">{assignmentLabel(a)}</p><p className="text-xs text-muted-foreground">{a.reviewCount >= 3 && a.averageRating !== null ? `Parent rating: ${a.averageRating.toFixed(1)}/5 from ${a.reviewCount} reviews` : 'Building parent review history'} · {a.completedPlacements} confirmed placements</p><p className="text-xs text-muted-foreground">Received {new Date(a.sentAt).toLocaleDateString('en-GB')}{a.acceptedAt ? ` · Accepted ${new Date(a.acceptedAt).toLocaleDateString('en-GB')}` : ''}{a.paidAt ? ` · Payment ${new Date(a.paidAt).toLocaleDateString('en-GB')}` : ''}{a.placedAt ? ` · Placed ${new Date(a.placedAt).toLocaleDateString('en-GB')}` : ''}</p></li>)}</ul> : <p className="py-3 text-sm text-muted-foreground">No agency has responded to this request yet.</p>}
      </CardContent></Card>
      {tutorIntroductions.length ? <Card><CardContent className="space-y-4 p-5">
        <div><h2 className="font-semibold">Tutor introductions</h2><p className="text-sm text-muted-foreground">Review tutors your agencies have introduced and see the response you sent for each one.</p></div>
        <ul className="divide-y">{tutorIntroductions.map((tutor) => {
          const inactive = Boolean(tutor.revokedAt) || new Date(tutor.expiresAt).getTime() <= Date.now();
          const statusLabel = tutor.responseStatus === 'INTERESTED' ? 'You are interested' :
            tutor.responseStatus === 'NOT_INTERESTED' ? 'You declined' :
            tutor.responseStatus === 'MORE_INFO' ? 'You requested more information' :
            tutor.revokedAt ? 'Link revoked' : inactive ? 'Link expired' : 'Awaiting your response';
          return <li key={tutor.id} className="space-y-2 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{tutor.tutorName}</p><Badge variant={tutor.responseStatus === 'INTERESTED' ? 'success' : tutor.responseStatus === 'PENDING' ? (inactive ? 'secondary' : 'warning') : 'default'}>{statusLabel}</Badge></div>
            <p className="text-sm text-muted-foreground">{tutor.subCity ?? 'Area not listed'} · {tutor.gender ?? 'Gender not specified'}</p>
            <p className="text-sm"><span className="text-muted-foreground">Grades:</span> {tutor.grades.join(', ') || 'Not listed'} · <span className="text-muted-foreground">Subjects:</span> {tutor.subjects.join(', ') || 'Not listed'}</p>
            <p className="text-xs text-muted-foreground">{tutor.respondedAt ? `Responded ${new Date(tutor.respondedAt).toLocaleDateString('en-GB')}` : `Introduction link expires ${new Date(tutor.expiresAt).toLocaleDateString('en-GB')}`}</p>{tutor.responseNote ? <p className="whitespace-pre-wrap rounded-md bg-muted/50 p-3 text-sm">Your note: {tutor.responseNote}</p> : null}
          </li>;
        })}</ul>
      </CardContent></Card> : null}
      <ParentProgressTimeline requestId={id} />
      {agencies.some((a) => a.status === 'PLACED') ? <form action={createReplacementRequest}><input type="hidden" name="requestId" value={id}/><Button type="submit" variant="outline" className="w-full">Request a replacement tutor</Button></form> : null}
      <form action={createRequestFromPrevious}><input type="hidden" name="requestId" value={id}/><Button type="submit" variant="outline" className="w-full">Create a new request using these details</Button></form>
      {agencies.filter((a) => a.status === 'PLACED').map((a) => {
        const feedback = feedbackByAssignment.get(a.id);
        return <Card key={a.id}><CardContent className="space-y-4 p-5">
          <div><h2 className="font-semibold">Feedback for {a.name}</h2><p className="text-sm text-muted-foreground">Your placement has been recorded. Share your experience to help improve the service.</p></div>
          <form action={submitParentFeedback} className="space-y-3">
            <input type="hidden" name="requestId" value={id}/><input type="hidden" name="assignmentId" value={a.id}/>
            <div className="space-y-2"><Label htmlFor={`rating-${a.id}`}>Overall rating</Label><select id={`rating-${a.id}`} name="rating" required defaultValue={feedback?.rating ?? ''} className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm"><option value="" disabled>Choose 1–5</option><option value="5">5 · Excellent</option><option value="4">4 · Good</option><option value="3">3 · Okay</option><option value="2">2 · Poor</option><option value="1">1 · Very poor</option></select></div>
            <div className="space-y-2"><Label htmlFor={`category-${a.id}`}>What is this feedback about?</Label><select id={`category-${a.id}`} name="category" defaultValue={feedback?.category ?? 'TUTOR_QUALITY'} className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm"><option value="TUTOR_QUALITY">Tutor quality</option><option value="AGENCY_COMMUNICATION">Agency communication</option><option value="SCHEDULING">Scheduling</option><option value="OTHER">Other</option></select></div>
            <div className="space-y-2"><Label htmlFor={`comment-${a.id}`}>Comment (optional)</Label><textarea id={`comment-${a.id}`} name="comment" rows={3} maxLength={1000} defaultValue={feedback?.comment ?? ''} className="w-full rounded-xl border border-input bg-background px-3 py-3 text-sm" placeholder="Tell us about your experience…"/></div>
            <Button type="submit" className="w-full">{feedback ? 'Update feedback' : 'Submit feedback'}</Button>
          </form>
        </CardContent></Card>;
      })}
      <Card><CardContent className="space-y-5 p-5">
        <div><h2 className="font-semibold">Request details</h2><p className="text-sm text-muted-foreground">{editable ? 'You can update these details while agencies have not started processing the request.' : 'This request is locked because an agency has started processing it or it is no longer open.'}</p></div>
        <form action={updateParentRequest} className="space-y-4">
          <input type="hidden" name="requestId" value={id}/>
          <div className="space-y-2"><Label htmlFor="childName">Child&apos;s name or nickname (private)</Label><Input id="childName" name="childName" maxLength={60} defaultValue={request.childName ?? ""} disabled={!editable}/></div>
          <div className="space-y-2"><Label htmlFor="gradeLevel">Child&apos;s grade</Label><select id="gradeLevel" name="gradeLevel" defaultValue={request.gradeLevel} disabled={!editable} className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm">{GRADES.map(g => <option key={g} value={g}>{g}</option>)}</select></div>
          <div className="space-y-2"><Label htmlFor="subCity">Sub-city</Label><select id="subCity" name="subCity" defaultValue={request.subCity} disabled={!editable} className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm">{SUB_CITIES.map(c => <option key={c} value={c}>{c}</option>)}</select></div>
          <div className="space-y-2"><Label htmlFor="locationDetail">Nearby landmark</Label><Input id="locationDetail" name="locationDetail" defaultValue={request.locationDetail ?? ''} maxLength={200} disabled={!editable}/></div>
          <div className="space-y-2"><Label htmlFor="weakSubjects">Subjects needed</Label><Input id="weakSubjects" name="weakSubjects" defaultValue={request.weakSubjects ?? ''} maxLength={300} disabled={!editable}/></div>
          <div className="grid grid-cols-2 gap-3"><div className="space-y-2"><Label htmlFor="sessionsPerWeek">Sessions per week</Label><select id="sessionsPerWeek" name="sessionsPerWeek" defaultValue={request.sessionsPerWeek} disabled={!editable} className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm">{SESSION_OPTIONS.map(n => <option key={n} value={n}>{n}</option>)}</select></div><div className="space-y-2"><Label htmlFor="budgetEtb">Monthly budget (ETB)</Label><Input id="budgetEtb" name="budgetEtb" type="number" min={BUDGET_MIN} max={BUDGET_MAX} defaultValue={request.budgetEtb ?? ''} disabled={!editable}/></div></div>
          <div className="space-y-2"><Label htmlFor="preferredTutorGender">Preferred tutor gender</Label><select id="preferredTutorGender" name="preferredTutorGender" defaultValue={request.preferredTutorGender ?? 'ANY'} disabled={!editable} className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm"><option value="ANY">Any</option><option value="MALE">Male</option><option value="FEMALE">Female</option></select></div>
          <div className="space-y-2"><Label htmlFor="notes">Additional notes</Label><textarea id="notes" name="notes" rows={3} maxLength={500} defaultValue={request.notes ?? ''} disabled={!editable} className="w-full rounded-xl border border-input bg-background px-3 py-3 text-sm"/></div>
          {editable ? <Button type="submit" className="w-full"><Save className="h-4 w-4"/> Save changes</Button> : null}
        </form>
        {request.status === 'CLOSED' && request.assignmentCount === 0 ? <form action={reopenParentRequest}><input type="hidden" name="requestId" value={id}/><Button type="submit" variant="outline" className="w-full">Reopen this request</Button><p className="mt-2 text-xs text-muted-foreground">Reopening makes this request available for agency matching again.</p></form> : null}
        {request.status === 'OPEN' && request.assignmentCount === 0 ? <form action={closeParentRequest}><input type="hidden" name="requestId" value={id}/><Button type="submit" variant="outline" className="w-full"><XCircle className="h-4 w-4"/> Close this request</Button><p className="mt-2 text-xs text-muted-foreground">Closing stops further agency matching. You can submit a new request later.</p></form> : null}
      </CardContent></Card>
    </main>
  );
}

export default function ParentRequestDetail(props: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; updated?: string; feedback?: string }> }) {
  return <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}><ParentRequestDetailContent {...props} /></Suspense>;
}
