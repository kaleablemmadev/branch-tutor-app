import { connection } from 'next/server';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Bell, MessageCircle, ShieldCheck, UserRound } from 'lucide-react';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { updateParentProfile, updateParentNotificationPreferences, deleteParentAccount } from './actions';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type PreferenceRow = { category: string; enabled: boolean };

async function ParentSettingsContent({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string; notifications?: string }> }) {
  await connection();
  const params = await searchParams;
  const session = await getSession();
  if (!session) redirect('/signin?next=/parent/settings');

  const { rows } = await pool.query<{ id: string; contactName: string | null; contactHandle: string | null }>(
    `SELECT id, "contactName", "contactHandle" FROM "Parent" WHERE "telegramId" = $1`,
    [Number(session.telegramId)],
  );
  if (!rows[0]) redirect('/register/parent');
  const { rows: preferences } = await pool.query<PreferenceRow>(
    `SELECT category, enabled FROM "ParentNotificationPreference" WHERE "parentId" = $1`, [rows[0].id],
  );
  const enabled = (category: string) => preferences.find((p) => p.category === category)?.enabled ?? true;

  return (
    <main className="space-y-6">
      <Link href="/parent" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4"/> Parent workspace</Link>
      <header className="space-y-2"><p className="text-sm font-medium text-primary">Parent account</p><h1 className="text-3xl font-semibold tracking-tight">Profile and support</h1><p className="text-sm text-muted-foreground">Keep your contact details current so agencies can reach you about your requests.</p></header>
      {params.notifications === '1' ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Notification preferences saved.</p> : null}
      {params.saved === '1' ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Your contact details were updated.</p> : null}
      {params.error === 'contact' ? <p role="alert" className="rounded-xl border border-rose-200 p-3 text-sm">Enter a phone number or Telegram username with at least 3 characters.</p> : null}
      <Card><CardContent className="space-y-4 p-5">
        <div className="flex items-center gap-2"><UserRound className="h-5 w-5 text-primary"/><h2 className="font-semibold">Contact information</h2></div>
        <form action={updateParentProfile} className="space-y-4">
          <div className="space-y-2"><Label htmlFor="contactName">Your name (optional)</Label><Input id="contactName" name="contactName" maxLength={100} defaultValue={rows[0].contactName ?? ''} placeholder="Name agencies should use"/></div>
          <div className="space-y-2"><Label htmlFor="contactHandle">Phone number or Telegram username</Label><Input id="contactHandle" name="contactHandle" required minLength={3} maxLength={100} defaultValue={rows[0].contactHandle ?? ''} placeholder="09… or @username"/></div>
          <Button type="submit" className="w-full">Save contact details</Button>
        </form>
      </CardContent></Card>
      <Card><CardContent className="space-y-4 p-5">
        <div><div className="flex items-center gap-2"><Bell className="h-5 w-5 text-primary"/><h2 className="font-semibold">Notification preferences</h2></div><p className="mt-1 text-sm text-muted-foreground">Choose which updates appear in your in-app notification centre.</p></div>
        <form action={updateParentNotificationPreferences} className="space-y-4">
          <label className="flex items-start gap-3"><input type="checkbox" name="REQUEST_UPDATES" defaultChecked={enabled('REQUEST_UPDATES')} className="mt-1"/><span><span className="block text-sm font-medium">Request updates</span><span className="text-xs text-muted-foreground">Changes to your request and agency responses.</span></span></label>
          <label className="flex items-start gap-3"><input type="checkbox" name="TUTOR_INTRODUCTIONS" defaultChecked={enabled('TUTOR_INTRODUCTIONS')} className="mt-1"/><span><span className="block text-sm font-medium">Tutor introductions</span><span className="text-xs text-muted-foreground">When an agency shares a tutor profile with you.</span></span></label>
          <label className="flex items-start gap-3"><input type="checkbox" name="PLACEMENT_UPDATES" defaultChecked={enabled('PLACEMENT_UPDATES')} className="mt-1"/><span><span className="block text-sm font-medium">Placement updates</span><span className="text-xs text-muted-foreground">Payment and placement progress.</span></span></label>
          <Button type="submit" className="w-full">Save notification preferences</Button>
        </form>
      </CardContent></Card>
      <Card><CardContent className="space-y-3 p-5">
        <div className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-primary"/><h2 className="font-semibold">Privacy and safety</h2></div>
        <p className="text-sm text-muted-foreground">Your child&apos;s optional nickname is visible only in your parent dashboard. Tutor introduction links show one selected tutor at a time and do not reveal the tutor&apos;s phone number.</p>
        <p className="text-sm text-muted-foreground">Do not share account codes or private payment details with anyone claiming to represent Branch Tutor.</p>
      </CardContent></Card>
      <Card className="border-red-200"><CardContent className="space-y-3 p-5">
        <h2 className="font-semibold text-red-700">Delete my parent account</h2>
        <p className="text-sm text-muted-foreground">This removes your profile and open requests. Requests already linked to a placement are kept in anonymized form for the placement record. This cannot be undone.</p>
        {params.error === 'confirm' ? <p className="text-sm text-red-700">Type DELETE to confirm.</p> : null}
        <form action={deleteParentAccount} className="space-y-3">
          <Input name="confirm" placeholder="Type DELETE" autoComplete="off" aria-label="Type DELETE to confirm"/>
          <Button type="submit" className="w-full bg-red-600 text-white hover:bg-red-700">Delete my account</Button>
        </form>
      </CardContent></Card>
      <Card><CardContent className="space-y-3 p-5">
        <div className="flex items-center gap-2"><MessageCircle className="h-5 w-5 text-primary"/><h2 className="font-semibold">Need help?</h2></div>
        <p className="text-sm text-muted-foreground">For help with a request or your account, contact Branch Tutor through the Telegram bot.</p>
        <Button asChild variant="outline" className="w-full"><a href="https://t.me/NextTutorBot" target="_blank" rel="noopener noreferrer">Open Telegram support</a></Button>
      </CardContent></Card>
    </main>
  );
}

export default function ParentSettingsPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string; notifications?: string }> }) {
  return <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading profile…</p>}><ParentSettingsContent searchParams={searchParams}/></Suspense>;
}
