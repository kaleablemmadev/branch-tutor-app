import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { verifyBusinessCodes, recheckBusinessChats } from './actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Send, Megaphone, Users, Clock, CheckCircle2, RefreshCw } from 'lucide-react';

const BOT = process.env.BOT_USERNAME?.replace(/^@/, '') || 'NextTutorBot';

const REASONS: Record<string, string> = {
  not_found: 'Telegram could not find that username. Check the spelling, and make sure the group or channel is public (it has a @username).',
  wrong_type: 'That username is the other kind of chat. Check whether it is a group or a channel.',
  bot_not_admin: `The bot is not an admin yet. Add @${BOT} as an admin with permission to post, then tap Check again.`,
  owner_not_admin: 'You must be an admin of this chat, signed in with the same Telegram account.',
  already_registered: 'This group or channel is already registered with another business.',
  unavailable: 'Telegram could not be reached just now. Tap Check again in a moment.',
  not_added: 'Confirm every chat before submitting.',
  sample: 'Please write the sample offer, between 20 and 3000 characters.',
};

type Failure = { kind: string; reason: string; detail: string };
function parseFailures(raw?: string): Failure[] {
  if (!raw) return [];
  return raw.split('|').map((part) => {
    const [kind = '', reason = '', ...rest] = part.split(':');
    return { kind, reason, detail: rest.join(':') };
  }).filter((f) => f.reason);
}

async function Verify({ error, failures }: { error?: string; failures: Failure[] }) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/register/business');

  const { rows: chats } = await pool.query<{ kind: string; username: string | null; verified: boolean }>(
    `SELECT kind, username, verified FROM "SignupChat" WHERE "telegramId" = $1 ORDER BY kind`,
    [Number(session.telegramId)],
  );
  if (chats.length === 0) redirect('/register/business');

  const allVerified = chats.every((c) => c.verified);
  const message = error && REASONS[error] ? REASONS[error] : null;
  const byKind = Object.fromEntries(failures.map((f) => [f.kind, f]));

  return (
    <main className="space-y-8">
      <header className="rise space-y-2">
        <p className="text-sm font-medium text-primary">Business</p>
        <h1 className="text-3xl font-semibold tracking-tight">Confirm your chats</h1>
        <p className="text-muted-foreground">
          Add @{BOT} to each group or channel as an admin with permission to post. You must also be an admin there. We check Telegram directly, so there are no codes to enter.
        </p>
        {message ? (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{message}</p>
        ) : null}
      </header>

      <Card>
        <CardContent className="divide-y divide-border p-2">
          {chats.map((c) => (
            <div key={c.kind} className="flex items-center gap-3 p-3">
              {c.kind === 'GROUP' ? <Users className="h-4 w-4 opacity-70" /> : <Megaphone className="h-4 w-4 opacity-70" />}
              <div className="min-w-0 flex-1">
                <p className="font-medium">@{c.username}</p>
                <p className="text-xs text-muted-foreground">{c.kind === 'GROUP' ? 'Group' : 'Channel'}</p>
                {!c.verified && byKind[c.kind] ? (
                  <p className="mt-1 text-xs text-red-700 dark:text-red-300">
                    {REASONS[byKind[c.kind].reason] ?? 'Not confirmed.'}
                    {byKind[c.kind].detail ? ` (${byKind[c.kind].detail})` : ''}
                  </p>
                ) : null}
              </div>
              {c.verified
                ? <Badge variant="success" className="gap-1"><CheckCircle2 className="h-3 w-3" /> Confirmed</Badge>
                : <Badge variant="warning" className="gap-1"><Clock className="h-3 w-3" /> Not confirmed</Badge>}
            </div>
          ))}
        </CardContent>
      </Card>

      {allVerified ? (
        <form action={verifyBusinessCodes} className="space-y-5">
          <p className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            Every chat is confirmed. Submit to send your business for approval.
          </p>
          <div className="space-y-2">
            <Label htmlFor="sampleOffer">Sample offer</Label>
            <p className="text-xs text-muted-foreground">Write one offer the way you want your posts to look, with the real details. The admin uses it to set up your template.</p>
            <textarea id="sampleOffer" name="sampleOffer" required minLength={20} maxLength={3000} rows={8} className="w-full resize-y rounded-xl border border-input bg-background px-3 py-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20" />
          </div>
          <Button type="submit" size="lg" className="w-full">Submit for approval</Button>
        </form>
      ) : (
        <div className="space-y-3">
          <form action={recheckBusinessChats}>
            <Button type="submit" size="lg" className="w-full"><RefreshCw className="h-4 w-4" /> Check again</Button>
          </form>
          <Button asChild variant="outline" size="lg" className="w-full">
            <a href={`https://t.me/${BOT}`} target="_blank" rel="noopener noreferrer"><Send className="h-4 w-4" /> Open the bot</a>
          </Button>
        </div>
      )}
    </main>
  );
}

export default function BusinessDone({ searchParams }: { searchParams: Promise<{ error?: string; r?: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <VerifyWithParams searchParams={searchParams} />
    </Suspense>
  );
}

async function VerifyWithParams({ searchParams }: { searchParams: Promise<{ error?: string; r?: string }> }) {
  const { error, r } = await searchParams;
  return <Verify error={error} failures={parseFailures(r)} />;
}
