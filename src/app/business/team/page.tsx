import { connection } from 'next/server';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { Users, ShieldCheck, UserRound, UserX, History } from 'lucide-react';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { getBusinessAccess, BUSINESS_PERMISSIONS } from '@/lib/business-access';
import { addTeamMember, revokeTeamMember, updateTeamMemberPermissions } from './actions';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

const PERMISSION_LABELS: Record<string, string> = {
  'offers:view': 'View offers',
  'offers:create': 'Create offers',
  'offers:edit': 'Edit and close offers',
  'applicants:view': 'View applicants',
  'applicants:manage': 'Manage applicant stages and notes',
  'invites:manage': 'Create and revoke tutor invitation links',
};

async function TeamContent({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string; revoked?: string; q?: string; status?: string }> }) {
  await connection();
  const session = await getSession();
  if (!session) redirect('/signin?next=/business/team');
  const access = await getBusinessAccess(session.telegramId);
  if (!access?.isOwner) redirect('/business');
  const params = await searchParams;
  const { error, saved, revoked } = params;
  const searchTerm = String(params.q ?? '').trim().slice(0, 80);
  const statusFilter = ['ACTIVE', 'REVOKED'].includes(params.status ?? '') ? params.status! : 'ALL';

  const { rows: activity } = await pool.query<{
    id: string; action: string; entityType: string | null; createdAt: Date;
    actorName: string; username: string | null;
  }>(
    `SELECT e.id, e.action, e."entityType", e."createdAt",
            COALESCE(NULLIF(s."firstName", ''), NULLIF(s.username, ''), 'Team member') AS "actorName",
            s.username
     FROM "AuditEvent" e
     LEFT JOIN "TelegramSubscriber" s ON s."auditRef" = e."actorRef"
     WHERE e.metadata->>'organizationId' = $1
     ORDER BY e."createdAt" DESC LIMIT 40`,
    [access.organizationId],
  );

  const { rows: members } = await pool.query<{
    id: string; telegramUserId: string; displayName: string; username: string | null;
    permissions: string[]; createdAt: Date; revokedAt: Date | null;
  }>(
    `SELECT m.id, m."telegramUserId"::text AS "telegramUserId",
            COALESCE(NULLIF(s."firstName", ''), NULLIF(s.username, ''), 'Telegram user') AS "displayName",
            s.username, m.permissions, m."createdAt", m."revokedAt"
     FROM "OrganizationMember" m
     LEFT JOIN "TelegramSubscriber" s ON s."telegramId" = m."telegramUserId"
     WHERE m."organizationId" = $1
       AND ($2 = 'ALL' OR ($2 = 'ACTIVE' AND m."revokedAt" IS NULL) OR ($2 = 'REVOKED' AND m."revokedAt" IS NOT NULL))
       AND ($3 = '' OR m."telegramUserId"::text ILIKE '%' || $3 || '%'
            OR COALESCE(s."firstName", '') ILIKE '%' || $3 || '%'
            OR COALESCE(s.username, '') ILIKE '%' || $3 || '%')
     ORDER BY m."createdAt" DESC LIMIT 100`,
    [access.organizationId, statusFilter, searchTerm],
  );
  const { rows: memberCounts } = await pool.query<{ active: number; revoked: number }>(
    `SELECT count(*) FILTER (WHERE "revokedAt" IS NULL)::int AS active,
            count(*) FILTER (WHERE "revokedAt" IS NOT NULL)::int AS revoked
     FROM "OrganizationMember" WHERE "organizationId" = $1`,
    [access.organizationId],
  );

  return (
    <main className="wide max-w-4xl space-y-6 pb-16">
      <div className="space-y-2">
        <p className="inline-flex items-center gap-2 text-sm font-semibold text-primary"><Users className="h-4 w-4" /> Business workspace</p>
        <h1 className="text-3xl font-semibold tracking-tight">Team access</h1>
        <p className="text-sm text-muted-foreground">Each teammate signs in with their own Telegram-linked account. You control exactly what they can do, and can revoke access at any time.</p>
      </div>
      {saved === '1' ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Team permissions saved.</p> : null}
      {revoked === '1' ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Team access revoked.</p> : null}
      {error === 'invalid' ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">Enter a valid Telegram user ID and select at least one permission.</p> : null}

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><UserRound className="h-5 w-5" /> Add a teammate</CardTitle><p className="text-sm text-muted-foreground">Ask the teammate for their Telegram numeric user ID. Never share your own login.</p></CardHeader>
        <CardContent>
          <form action={addTeamMember} className="space-y-4">
            <div className="space-y-2"><Label htmlFor="telegramUserId">Teammate Telegram user ID</Label><Input id="telegramUserId" name="telegramUserId" inputMode="numeric" required minLength={5} maxLength={15} placeholder="e.g. 123456789" /></div>
            <fieldset className="space-y-2"><legend className="text-sm font-medium">Permissions</legend><div className="grid gap-2 sm:grid-cols-2">{BUSINESS_PERMISSIONS.map(permission => <label key={permission} className="flex items-start gap-2 rounded-lg border p-3 text-sm"><input type="checkbox" name="permissions" value={permission} defaultChecked={permission === 'offers:view' || permission === 'applicants:view'} className="mt-0.5" /><span>{PERMISSION_LABELS[permission]}</span></label>)}</div></fieldset>
            <Button type="submit"><Users className="h-4 w-4" /> Add or update teammate</Button>
          </form>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <div className="flex items-center justify-between"><h2 className="text-xl font-semibold">Team members</h2><div className="flex flex-wrap gap-2"><Badge variant="success">{memberCounts[0]?.active ?? 0} active</Badge><Badge variant="secondary">{memberCounts[0]?.revoked ?? 0} revoked</Badge></div></div>
        <form method="get" className="grid gap-2 rounded-xl border p-3 sm:grid-cols-[1fr_160px_auto]">
          <input type="search" name="q" defaultValue={searchTerm} maxLength={80} placeholder="Search name, username or Telegram ID…" className="h-10 min-w-0 rounded-lg border border-input bg-background px-3 text-sm"/>
          <select name="status" defaultValue={statusFilter} className="h-10 rounded-lg border border-input bg-background px-3 text-sm"><option value="ALL">All members</option><option value="ACTIVE">Active only</option><option value="REVOKED">Revoked only</option></select>
          <Button type="submit" variant="outline">Filter members</Button>
          {(searchTerm || statusFilter !== 'ALL') ? <Button asChild type="button" variant="ghost"><Link href="/business/team">Clear filters</Link></Button> : null}
        </form>
        <p className="text-xs text-muted-foreground">{members.length} matching team member{members.length === 1 ? '' : 's'}{members.length === 100 ? ' · latest 100' : ''}</p>
        {members.length ? <ul className="space-y-3">{members.map(member => (
          <li key={member.id}>
            <Card>
              <CardContent className="space-y-4 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div><p className="font-semibold">{member.displayName}</p><p className="text-xs text-muted-foreground">Telegram ID: {member.telegramUserId}{member.username ? ` · @${member.username}` : ''}</p></div>
                  <Badge variant={member.revokedAt ? 'secondary' : 'success'}>{member.revokedAt ? 'Revoked' : 'Active'}</Badge>
                </div>
                {!member.revokedAt ? (
                  <>
                    <form action={updateTeamMemberPermissions} className="space-y-3">
                      <input type="hidden" name="memberId" value={member.id} />
                      <fieldset className="grid gap-2 sm:grid-cols-2">{BUSINESS_PERMISSIONS.map(permission => <label key={permission} className="flex items-start gap-2 rounded-lg border p-2 text-sm"><input type="checkbox" name="permissions" value={permission} defaultChecked={member.permissions.includes(permission)} className="mt-0.5" /><span>{PERMISSION_LABELS[permission]}</span></label>)}</fieldset>
                      <Button type="submit" variant="outline" size="sm"><ShieldCheck className="h-4 w-4" /> Save permissions</Button>
                    </form>
                    <form action={revokeTeamMember}><input type="hidden" name="memberId" value={member.id} /><Button type="submit" variant="outline" size="sm"><UserX className="h-4 w-4" /> Revoke access</Button></form>
                  </>
                ) : <p className="text-xs text-muted-foreground">This member can no longer access your business workspace.</p>}
              </CardContent>
            </Card>
          </li>
        ))}</ul> : <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">{searchTerm || statusFilter !== 'ALL' ? 'No team members match these filters.' : 'No team members yet.'}</CardContent></Card>}
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2"><History className="h-5 w-5 text-muted-foreground" /><div><h2 className="text-xl font-semibold">Team activity</h2><p className="text-sm text-muted-foreground">Recent changes, attributed to the person who performed them.</p></div></div>
        <Card><CardContent className="p-4">
          {activity.length ? <ul className="divide-y">{activity.map((event) => <li key={event.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><p className="text-sm font-medium">{event.action.toLowerCase().replaceAll('_', ' ')}</p><p className="text-xs text-muted-foreground">{event.actorName}{event.username ? ` · @${event.username}` : ''} · {event.entityType?.toLowerCase().replaceAll('_', ' ') ?? 'workspace'}</p></div><time className="text-xs text-muted-foreground">{new Date(event.createdAt).toLocaleString('en-GB')}</time></li>)}</ul> : <p className="py-6 text-center text-sm text-muted-foreground">Team changes will appear here as they happen.</p>}
        </CardContent></Card>
      </section>
    </main>
  );
}

export default function BusinessTeamPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string; revoked?: string; q?: string; status?: string }> }) {
  return <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading team settings…</p>}><TeamContent searchParams={searchParams} /></Suspense>;
}
