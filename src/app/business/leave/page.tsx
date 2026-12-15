import { connection } from 'next/server';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Clock3, LogOut } from 'lucide-react';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { getBusinessAccess } from '@/lib/business-access';
import { deleteBusinessNow } from './actions';
import { submitBusinessLeaveRequest } from './actions';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

const REASONS: Record<string,string> = {
  NO_TUTORS: 'Not getting enough tutors',
  NO_STUDENTS: 'Not getting enough students',
  PRICE: 'Too expensive',
  TECH: 'Technical problems',
  OTHER: 'Other',
};
const STATUS: Record<string,string> = { PENDING: 'Awaiting admin review', REJECTED: 'Not approved', APPROVED: 'Approved' };

async function BusinessLeaveContent({ searchParams }: { searchParams: Promise<{ error?: string; submitted?: string }> }) {
  await connection();
  const session = await getSession();
  if (!session) redirect('/signin?next=/business/leave');
  const access = await getBusinessAccess(session.telegramId);
  if (!access?.isOwner) redirect('/business');
  const params = await searchParams;
  const { rows: requests } = await pool.query<{ id: string; reasonCode: string; reasonText: string | null; status: string; requestedAt: Date; decidedAt: Date | null }>(
    `SELECT id, "reasonCode", "reasonText", status, "requestedAt", "decidedAt"
     FROM "LeaveRequest" WHERE "organizationId" = $1
     ORDER BY "requestedAt" DESC LIMIT 10`,
    [access.organizationId],
  );
  const pending = requests.some((r) => r.status === 'PENDING');

  return (
    <main className="wide max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-3"><div><p className="text-sm font-medium text-primary">Business workspace</p><h1 className="text-3xl font-semibold tracking-tight">Account departure</h1><p className="mt-1 text-sm text-muted-foreground">Request account closure through the existing admin approval process.</p></div><Button asChild variant="outline" size="sm"><Link href="/business"><ArrowLeft className="h-4 w-4" /> Workspace</Link></Button></div>
      {params.submitted === '1' ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Your request has been submitted. Your offers remain open until an administrator approves it.</p> : null}
      {params.error === 'pending' ? <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">You already have a pending request.</p> : null}
      {params.error === 'reason' ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">Choose a valid reason.</p> : null}
      <Card><CardHeader><CardTitle className="flex items-center gap-2"><Clock3 className="h-5 w-5" /> Request history</CardTitle></CardHeader><CardContent>
        {requests.length ? <ul className="divide-y">{requests.map((r) => <li key={r.id} className="space-y-1 py-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{REASONS[r.reasonCode] ?? r.reasonCode}</p><Badge variant={r.status === 'PENDING' ? 'warning' : r.status === 'APPROVED' ? 'success' : 'secondary'}>{STATUS[r.status] ?? r.status}</Badge></div>{r.reasonText ? <p className="text-sm text-muted-foreground">{r.reasonText}</p> : null}<p className="text-xs text-muted-foreground">Requested {new Date(r.requestedAt).toLocaleString('en-GB')}{r.decidedAt ? ` · Decided ${new Date(r.decidedAt).toLocaleDateString('en-GB')}` : ''}</p></li>)}</ul> : <p className="py-4 text-sm text-muted-foreground">No leave requests yet.</p>}
      </CardContent></Card>
      {access?.isOwner ? <Card className="border-red-200"><CardContent className="space-y-3 p-5"><p className="font-semibold text-red-700">Delete this business now</p><p className="text-sm text-muted-foreground">Only available when the business has no offers, placements or subscriptions. Otherwise, use the leave request below.</p><form action={deleteBusinessNow} className="space-y-3"><input name="confirm" placeholder="Type DELETE" autoComplete="off" aria-label="Type DELETE to confirm" className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm"/><Button type="submit" className="w-full bg-red-600 text-white hover:bg-red-700">Delete business</Button></form></CardContent></Card> : null}
      {!pending ? <Card><CardHeader><CardTitle className="flex items-center gap-2"><LogOut className="h-5 w-5" /> Submit a leave request</CardTitle><p className="text-sm text-muted-foreground">Your offers stay open while the request is reviewed. Approval requires the administrator to confirm that the account is settled.</p></CardHeader><CardContent><form action={submitBusinessLeaveRequest} className="space-y-4"><div className="space-y-2"><label htmlFor="reasonCode" className="text-sm font-medium">Reason</label><select id="reasonCode" name="reasonCode" required defaultValue="" className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm"><option value="" disabled>Select a reason</option>{Object.entries(REASONS).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></div><div className="space-y-2"><label htmlFor="reasonText" className="text-sm font-medium">Additional note (optional)</label><textarea id="reasonText" name="reasonText" maxLength={500} rows={4} className="w-full rounded-xl border border-input bg-background px-3 py-3 text-sm" placeholder="Tell us more…"/></div><Button type="submit">Submit leave request</Button></form></CardContent></Card> : <p className="rounded-xl border p-4 text-sm text-muted-foreground">A request is already awaiting review. No second request can be submitted.</p>}
    </main>
  );
}

export default function BusinessLeavePage(props: { searchParams: Promise<{ error?: string; submitted?: string }> }) {
  return <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}><BusinessLeaveContent {...props} /></Suspense>;
}
