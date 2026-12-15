import { pool } from '@/lib/db';
import { Card, CardContent } from '@/components/ui/card';

type Assignment = {
  id: string;
  agencyName: string;
  sentAt: Date;
  acceptedAt: Date | null;
  paidAt: Date | null;
  placedAt: Date | null;
};
type TutorShare = {
  id: string;
  assignmentId: string;
  tutorName: string;
  createdAt: Date;
  responseStatus: string;
  respondedAt: Date | null;
  responseNote: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
};
type TimelineEvent = { at: Date; title: string; detail?: string; state: 'done' | 'pending' | 'closed' };

function formatDate(value: Date) {
  return new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
}

export async function ParentProgressTimeline({ requestId }: { requestId: string }) {
  const { rows: assignments } = await pool.query<Assignment>(
    `SELECT a.id, o.name AS "agencyName", a."sentAt", a."acceptedAt", a."paidAt", a."placedAt"
     FROM "Assignment" a
     JOIN "Organization" o ON o.id = a."organizationId"
     WHERE a."requestId" = $1
     ORDER BY a."sentAt" DESC`,
    [requestId],
  );
  if (!assignments.length) return null;

  const { rows: shares } = await pool.query<TutorShare>(
    `SELECT ps.id, ps."assignmentId", COALESCE(s."firstName", 'Tutor') AS "tutorName",
            ps."createdAt", ps."responseStatus", ps."respondedAt", ps."responseNote",
            ps."expiresAt", ps."revokedAt"
     FROM "ParentTutorShare" ps
     JOIN "TelegramSubscriber" s ON s.id = ps."subscriberId"
     WHERE ps."requestId" = $1
     ORDER BY ps."createdAt" ASC`,
    [requestId],
  );

  return (
    <Card>
      <CardContent className="space-y-5 p-5">
        <div>
          <h2 className="font-semibold">Request progress</h2>
          <p className="text-sm text-muted-foreground">A history of agency actions, tutor introductions, and your responses.</p>
        </div>
        <div className="space-y-5">
          {assignments.map((assignment) => {
            const events: TimelineEvent[] = [
              { at: assignment.sentAt, title: 'Request received by agency', detail: assignment.agencyName, state: 'done' },
            ];
            if (assignment.acceptedAt) events.push({ at: assignment.acceptedAt, title: 'Agency accepted your request', state: 'done' });
            for (const share of shares.filter((item) => item.assignmentId === assignment.id)) {
              events.push({
                at: share.createdAt,
                title: 'Tutor introduced: ' + share.tutorName,
                detail: 'The agency shared a private tutor profile with you.',
                state: 'done',
              });
              if (share.respondedAt) {
                const response = share.responseStatus === 'INTERESTED'
                  ? 'You are interested'
                  : share.responseStatus === 'NOT_INTERESTED'
                    ? 'You declined this tutor'
                    : 'You requested more information';
                events.push({
                  at: share.respondedAt,
                  title: 'Your response: ' + response,
                  detail: share.responseNote || undefined,
                  state: 'done',
                });
              } else if (share.revokedAt || share.expiresAt.getTime() <= Date.now()) {
                events.push({
                  at: share.revokedAt ?? share.expiresAt,
                  title: 'Tutor introduction link is no longer active',
                  detail: 'Ask the agency to send a new introduction if needed.',
                  state: 'closed',
                });
              } else {
                events.push({
                  at: share.createdAt,
                  title: 'Waiting for your response to ' + share.tutorName,
                  detail: 'Open the tutor introduction link from your notifications.',
                  state: 'pending',
                });
              }
            }
            if (assignment.paidAt) events.push({ at: assignment.paidAt, title: 'Payment confirmed', state: 'done' });
            if (assignment.placedAt) events.push({ at: assignment.placedAt, title: 'Tutor placement confirmed', state: 'done' });
            events.sort((a, b) => a.at.getTime() - b.at.getTime());

            return (
              <section key={assignment.id} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-medium">{assignment.agencyName}</h3>
                  <span className="text-xs text-muted-foreground">{events.length} updates</span>
                </div>
                <ol className="space-y-3 border-l pl-4">
                  {events.map((event, index) => (
                    <li key={assignment.id + '-' + index} className="relative space-y-1">
                      <span className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ${event.state === 'done' ? 'bg-primary' : event.state === 'pending' ? 'bg-amber-500' : 'bg-muted-foreground'}`} />
                      <p className="text-sm font-medium">{event.title}</p>
                      {event.detail ? <p className="text-xs text-muted-foreground">{event.detail}</p> : null}
                      <p className="text-xs text-muted-foreground">{formatDate(event.at)}</p>
                    </li>
                  ))}
                </ol>
              </section>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
