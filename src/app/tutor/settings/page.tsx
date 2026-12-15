import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, Bell, BellOff, Pause, Play, Ban } from 'lucide-react';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { getTutorProfile } from '@/lib/tutors';
import { updateAlerts, undoTooFarSefer, deleteTutorAccount } from './actions';
import { saveQuietHours, ensureReferralCode } from '../actions-features';
import { setQuietListMode } from './actions';
import { getStrings } from '@/lib/i18n';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

async function SettingsContent() {
  const { t } = await getStrings();
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor/settings');
  const profile = await getTutorProfile(Number(session.telegramId));
  if (!profile) redirect('/register/tutor');

  const { rows } = await pool.query<{ enabled: boolean }>(
    `SELECT p.enabled FROM "NotificationPreference" p
     JOIN "TelegramSubscriber" s ON s.id = p."subscriberId"
     WHERE s."telegramId" = $1 AND p.category = 'OFFER_ALERTS'`,
    [Number(session.telegramId)],
  );
  const alertsOn = rows[0]?.enabled ?? true;
  const { rows: listRows } = await pool.query<{ enabled: boolean }>(
    `SELECT p.enabled FROM "NotificationPreference" p JOIN "TelegramSubscriber" s ON s.id = p."subscriberId" WHERE s."telegramId" = $1 AND p.category = 'OFFER_LIST'`,
    [Number(session.telegramId)],
  );
  const listOn = listRows[0]?.enabled ?? false;
  const { rows: [early] } = await pool.query<{ credits: number }>(
    `SELECT ((SELECT count(*) FROM "Referral" r WHERE r."referrerTelegramId" = $1 AND r."usedByTelegramId" IS NOT NULL)
            - (SELECT count(*) FROM "OfferApplication" a
               JOIN "TelegramSubscriber" s2 ON s2.id = a."subscriberId"
               JOIN "TutoringOffer" t2 ON t2.id = a."offerId"
               WHERE s2."telegramId" = $1 AND a."appliedAt" < t2."postedAt" + interval '6 hours'))::int AS credits`,
    [Number(session.telegramId)],
  );
  const earlyCredits = Math.max(0, early?.credits ?? 0);
  const quietOn = profile.quietFromHour !== null && profile.quietToHour !== null && profile.quietFromHour !== profile.quietToHour;
  const referralCode = await ensureReferralCode(Number(session.telegramId));

  let statusText = 'Active';
  if (profile.status === 'STOPPED') statusText = 'All messages are stopped';
  else if (profile.status === 'PAUSED' && profile.pausedUntil) {
    statusText = `Paused until ${new Date(profile.pausedUntil).toLocaleDateString('en-GB')}`;
  }

  const { rows: tooFar } = await pool.query<{ seferId: string; name: string; subCity: string }>(
    `SELECT sf.id AS "seferId", sf.name, sf."subCity"
     FROM "SeferExclusion" x
     JOIN "TelegramSubscriber" s ON s.id = x."subscriberId"
     JOIN "Sefer" sf ON sf.id = x."seferId"
     WHERE s."telegramId" = $1 AND x.kind = 'TOO_FAR'
     ORDER BY sf.name`,
    [Number(session.telegramId)],
  );

  return (
    <main className="wide space-y-6">
      <Link href="/tutor" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to offers
      </Link>
      <header className="rise space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">{t.settingsTitle}</h1>
        <p className="text-muted-foreground">These match the bot&apos;s /settings.</p>
      </header>

      <Card className="rise">
        <CardContent className="grid gap-3 p-5 sm:grid-cols-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:col-span-2">{t.prefsGlance}</p>
          <div className="rounded-2xl bg-emerald-50 p-4"><p className="text-xs text-emerald-700">{t.alertsLabel}</p><p className="font-semibold">{alertsOn ? t.on : t.off}</p></div>
          <div className="rounded-2xl bg-emerald-50 p-4"><p className="text-xs text-emerald-700">{t.quietLabel}</p><p className="font-semibold">{quietOn ? `${String(profile.quietFromHour).padStart(2, '0')}:00 – ${String(profile.quietToHour).padStart(2, '0')}:00` : t.off}</p></div>
          <div className="rounded-2xl bg-emerald-50 p-4"><p className="text-xs text-emerald-700">{t.summaryLabel}</p><p className="font-semibold">{listOn ? t.on : t.off}</p></div>
          <div className="rounded-2xl bg-emerald-50 p-4"><p className="text-xs text-emerald-700">{t.earlyLabel}</p><p className="font-semibold">{earlyCredits} {earlyCredits === 1 ? 'sequence' : 'sequences'} available</p></div>
        </CardContent>
      </Card>

      <Card className="rise">
        <CardContent className="divide-y divide-border p-2">
          <form action={updateAlerts} className="flex items-center justify-between gap-4 p-4">
            <div>
              <p className="font-medium">Offer alerts</p>
              <p className="text-sm text-muted-foreground">Get new offers that match you</p>
            </div>
            <input type="hidden" name="action" value={alertsOn ? 'alerts:off' : 'alerts:on'} />
            <Button type="submit" variant={alertsOn ? 'default' : 'outline'} className="min-w-28">
              {alertsOn ? <><Bell className="h-4 w-4" /> On</> : <><BellOff className="h-4 w-4" /> Off</>}
            </Button>
          </form>
          <div className="flex items-center justify-between gap-4 p-4">
            <div>
              <p className="font-medium">Status</p>
              <p className="text-sm text-muted-foreground">{statusText}</p>
            </div>
            <Badge variant={profile.status === 'ACTIVE' ? 'success' : 'warning'}>{profile.status.toLowerCase()}</Badge>
          </div>
        </CardContent>
      </Card>

      <div className="rise grid gap-3 sm:grid-cols-3">
        <form action={updateAlerts}>
          <input type="hidden" name="action" value="pause" />
          <Button type="submit" variant="outline" className="w-full"><Pause className="h-4 w-4" /> Pause 30 days</Button>
        </form>
        <form action={updateAlerts}>
          <input type="hidden" name="action" value="resume" />
          <Button type="submit" variant="outline" className="w-full"><Play className="h-4 w-4" /> Resume</Button>
        </form>
        <form action={updateAlerts}>
          <input type="hidden" name="action" value="stop" />
          <Button type="submit" variant="outline" className="w-full text-red-600 hover:text-red-700 dark:text-red-300"><Ban className="h-4 w-4" /> Stop all messages</Button>
        </form>
        <Card className="lg:col-span-2">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="max-w-md">
              <p className="font-semibold">Summary after quiet hours</p>
              <p className="text-sm text-muted-foreground">When quiet hours end, get one list of the offers that matched while you were off, instead of nothing.</p>
            </div>
            <form action={setQuietListMode}>
              <input type="hidden" name="enabled" value={listOn ? '0' : '1'} />
              <Button type="submit" variant={listOn ? 'default' : 'outline'} className="min-w-28">{listOn ? 'On' : 'Off'}</Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardContent className="space-y-3 p-5">
            <p className="font-semibold">Quiet hours</p>
            <p className="text-sm text-muted-foreground">No phone alerts between these hours (Ethiopia time). Offers still wait in the app.</p>
            <form action={saveQuietHours} className="flex flex-wrap items-end gap-3">
              <label className="text-sm">From
                <select name="from" defaultValue={profile.quietFromHour ?? ''} className="ml-2 h-10 rounded-xl border border-input bg-background px-3 text-sm">
                  <option value="">Off</option>
                  {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
                </select>
              </label>
              <label className="text-sm">To
                <select name="to" defaultValue={profile.quietToHour ?? ''} className="ml-2 h-10 rounded-xl border border-input bg-background px-3 text-sm">
                  <option value="">Off</option>
                  {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
                </select>
              </label>
              <Button type="submit" variant="outline" size="sm">Save quiet hours</Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardContent className="space-y-2 p-5">
            <p className="font-semibold">Invite a tutor</p>
            <p className="text-sm text-muted-foreground">Share this link. Your code: <span className="font-mono">{referralCode}</span></p>
            <p className="break-all rounded-xl bg-muted px-3 py-2 font-mono text-xs">{`/register/tutor?ref=${referralCode}`}</p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2 border-red-200">
          <CardContent className="space-y-3 p-5">
            <p className="font-semibold text-red-700">Delete my tutor account</p>
            <p className="text-sm text-muted-foreground">This permanently deletes your profile, preferences, documents, photo, application history and delivery history. It cannot be undone. Your Telegram chat with the bot stays, but NextTutor stops messaging you.</p>
            <form action={deleteTutorAccount} className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <input name="confirm" required pattern="DELETE" placeholder="Type DELETE to confirm" className="h-10 flex-1 rounded-xl border border-input bg-background px-3 text-sm outline-none focus:border-red-400" />
              <Button type="submit" variant="ghost" className="bg-red-600 text-white hover:bg-red-700 hover:text-white">Delete account</Button>
            </form>
          </CardContent>
        </Card>
        {tooFar.length ? (
          <Card className="lg:col-span-2">
            <CardContent className="space-y-3 p-5">
              <p className="font-semibold">Sefers you marked “Too far”</p>
              <p className="text-sm text-muted-foreground">Their offers are hidden from you. Undo to see them again.</p>
              <ul className="divide-y">
                {tooFar.map((t) => (
                  <li key={t.seferId} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span>{t.name} <span className="text-muted-foreground">· {t.subCity}</span></span>
                    <form action={undoTooFarSefer}>
                      <input type="hidden" name="seferId" value={t.seferId} />
                      <Button type="submit" variant="outline" size="sm">Undo</Button>
                    </form>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </main>
  );
}

export default function TutorSettings() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <SettingsContent />
    </Suspense>
  );
}
