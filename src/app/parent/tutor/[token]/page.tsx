import { connection } from 'next/server';
import { Suspense } from 'react';
import { createHash } from 'node:crypto';
import { notFound } from 'next/navigation';
import { pool } from '@/lib/db';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { respondToTutorIntroduction } from './actions';

export const metadata = { robots: { index: false, follow: false } };

async function ParentTutorIntroductionContent({ params, searchParams }: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ responded?: string; error?: string }>;
}) {
  await connection();
  const { token } = await params;
  const query = await searchParams;
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) notFound();
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const { rows } = await pool.query<{
    tutorName: string; subCity: string | null; seferName: string | null;
    grades: string[]; subjects: string[]; gender: string | null;
    requestGrade: string; requestSubCity: string; agencyName: string; agencyUsername: string | null;
    expiresAt: Date; revokedAt: Date | null; responseStatus: string; responseNote: string | null; respondedAt: Date | null;
  }>(
    `SELECT COALESCE(s."firstName", 'Tutor') AS "tutorName", s."subCity", sf.name AS "seferName",
            s.grades, s.subjects, s.gender, r."gradeLevel" AS "requestGrade",
            r."subCity" AS "requestSubCity", o.name AS "agencyName", o."telegramUsername" AS "agencyUsername",
            ps."expiresAt", ps."revokedAt", ps."responseStatus", ps."responseNote", ps."respondedAt"
     FROM "ParentTutorShare" ps
     JOIN "ParentRequest" r ON r.id = ps."requestId"
     JOIN "Assignment" a ON a.id = ps."assignmentId"
     JOIN "Organization" o ON o.id = a."organizationId"
     JOIN "TelegramSubscriber" s ON s.id = ps."subscriberId"
     LEFT JOIN "Sefer" sf ON sf.id = s."seferId"
     WHERE ps."tokenHash" = $1 AND ps."revokedAt" IS NULL AND ps."expiresAt" > now()`,
    [tokenHash],
  );
  const tutor = rows[0];
  if (!tutor) notFound();
  const responded = tutor.responseStatus !== 'PENDING';
  const rawAgencyUsername = tutor.agencyUsername?.replace(/^@/, '') ?? '';
  const agencyUsername = /^[A-Za-z0-9_]{5,32}$/.test(rawAgencyUsername) ? rawAgencyUsername : null;

  return (
    <main className="mx-auto w-full max-w-xl space-y-5 px-4 py-8">
      <header className="space-y-2"><p className="text-sm font-semibold text-primary">Tutor introduction</p><h1 className="text-2xl font-semibold tracking-tight">A tutor for your child</h1><p className="text-sm text-muted-foreground">{tutor.agencyName} selected this tutor for your {tutor.requestGrade} request in {tutor.requestSubCity}.</p></header>
      <Card><CardContent className="space-y-4 p-5">
        <div className="flex items-start justify-between gap-3"><div><h2 className="text-xl font-semibold">{tutor.tutorName}</h2><p className="text-sm text-muted-foreground">{tutor.subCity ?? 'Area not listed'}{tutor.seferName ? ` · ${tutor.seferName}` : ''}</p></div><Badge variant="secondary">Suggested tutor</Badge></div>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div><p className="text-xs text-muted-foreground">Grades</p><p className="mt-1 font-medium">{tutor.grades.join(', ') || 'Not listed'}</p></div>
          <div><p className="text-xs text-muted-foreground">Gender</p><p className="mt-1 font-medium">{tutor.gender ?? 'Not specified'}</p></div>
          <div className="col-span-2"><p className="text-xs text-muted-foreground">Subjects</p><p className="mt-1 font-medium">{tutor.subjects.join(', ') || 'Not listed'}</p></div>
        </div>
        <p className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">This private link shows information about this tutor only. The tutor&apos;s phone number is not shared here. Your response will go to the agency.</p>
      </CardContent></Card>
      {query.responded === '1' || responded ? <Card><CardContent className="space-y-2 p-5"><Badge variant={tutor.responseStatus === 'INTERESTED' ? 'success' : 'secondary'}>Response recorded</Badge><p className="font-medium">{tutor.responseStatus === 'INTERESTED' ? 'You are interested in this tutor.' : tutor.responseStatus === 'NOT_INTERESTED' ? 'You declined this tutor.' : 'You requested more information.'}</p><p className="text-sm text-muted-foreground">The agency has been notified. You can contact them directly if you need to discuss your response.</p>{tutor.responseNote ? <p className="whitespace-pre-wrap rounded-md bg-muted/50 p-3 text-sm">Your note: {tutor.responseNote}</p> : null}{agencyUsername ? <a href={`https://t.me/${agencyUsername}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border px-4 text-sm font-medium hover:bg-accent">Contact {tutor.agencyName} on Telegram</a> : <p className="text-xs text-muted-foreground">The agency has not published a Telegram contact link.</p>}</CardContent></Card> : <Card><CardContent className="space-y-4 p-5">
        <div><h2 className="font-semibold">What do you think?</h2><p className="text-sm text-muted-foreground">Choose one response. You do not need a Branch Tutor account.</p></div>
        {query.error ? <p role="alert" className="text-sm text-rose-600">This link has expired or is no longer active.</p> : null}
        <form action={respondToTutorIntroduction} className="space-y-3">
          <input type="hidden" name="token" value={token}/>
          <label className="flex items-center gap-3 rounded-lg border p-3 text-sm"><input type="radio" name="responseStatus" value="INTERESTED" required/> I am interested in this tutor</label>
          <label className="flex items-center gap-3 rounded-lg border p-3 text-sm"><input type="radio" name="responseStatus" value="MORE_INFO" required/> I would like more information</label>
          <label className="flex items-center gap-3 rounded-lg border p-3 text-sm"><input type="radio" name="responseStatus" value="NOT_INTERESTED" required/> I am not interested</label>
          <textarea name="responseNote" maxLength={500} rows={3} placeholder="Optional note for the agency" className="w-full rounded-xl border border-input bg-background px-3 py-3 text-sm"/>
          <Button type="submit" className="w-full">Send response</Button>
        </form>
      </CardContent></Card>}
      <p className="text-center text-xs text-muted-foreground">This link expires {new Date(tutor.expiresAt).toLocaleDateString('en-GB')}.</p>
    </main>
  );
}

export default function ParentTutorIntroduction(props: { params: Promise<{ token: string }>; searchParams: Promise<{ responded?: string; error?: string }> }) {
  return <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}><ParentTutorIntroductionContent {...props} /></Suspense>;
}
