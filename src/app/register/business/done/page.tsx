import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';
import { verifyBusinessCodes } from './actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Send, Megaphone, Users, Clock, CheckCircle2 } from 'lucide-react';

const BOT = process.env.BOT_USERNAME?.replace(/^@/, '') || 'NextTutorBot';
const ERRORS: Record<string, string> = {
  wrong_code: 'That code is not right. Copy it exactly from your group or channel.',
  not_added: 'The bot has not seen one of your chats yet. Add the bot as an admin, then try again.',
  sample: 'Please write the sample offer, between 20 and 3000 characters.',
};

async function Verify({ error }: { error?: string }) {
  const session = await getSession();
  if (!session) redirect('/signin?next=/register/business');

  const { rows: chats } = await pool.query<{ kind: string; username: string | null; chatId: string | null; code: string | null; verified: boolean }>(
    `SELECT kind, username, "chatId"::text AS "chatId", code, verified FROM "SignupChat" WHERE "telegramId" = $1 ORDER BY kind`,
    [Number(session.telegramId)],
  );
  if (chats.length === 0) redirect('/register/business');

  const allReady = chats.every((c) => c.chatId && c.code);

  return (
    <main className="space-y-8">
      <header className="rise space-y-2">
        <p className="text-sm font-medium text-primary">Business</p>
        <h1 className="text-3xl font-semibold tracking-tight">Confirm your chats</h1>
        <p className="text-muted-foreground">
          Add @{BOT} to each chat as an admin, with permission to post. The bot sends a setup code for each one privately to you in Telegram. Enter those codes here.
        </p>
        {error && ERRORS[error] ? <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{ERRORS[error]}</p> : null}
      </header>

      <Card>
        <CardContent className="divide-y divide-border p-2">
          {chats.map((c) => (
            <div key={c.kind} className="flex items-center gap-3 p-3">
              {c.kind === 'GROUP' ? <Users className="h-4 w-4 opacity-70" /> : <Megaphone className="h-4 w-4 opacity-70" />}
              <div className="min-w-0 flex-1">
                <p className="font-medium">@{c.username}</p>
                <p className="text-xs text-muted-foreground">{c.kind === 'GROUP' ? 'Group' : 'Channel'}</p>
              </div>
              {c.verified ? <Badge variant="success" className="gap-1"><CheckCircle2 className="h-3 w-3" /> Confirmed</Badge>
                : c.chatId ? <Badge variant="warning">Enter code</Badge>
                : <Badge className="gap-1"><Clock className="h-3 w-3" /> Waiting for bot</Badge>}
            </div>
          ))}
        </CardContent>
      </Card>

      {!allReady ? (
        <div className="space-y-3">
          <Button asChild size="lg" className="w-full">
            <a href={`https://t.me/${BOT}`} target="_blank" rel="noopener noreferrer"><Send className="h-4 w-4" /> Open the bot</a>
          </Button>
          <p className="text-center text-xs text-muted-foreground">Once the bot is an admin in each chat, reload this page.</p>
        </div>
      ) : (
        <form action={verifyBusinessCodes} className="space-y-5">
          {chats.every((c) => c.verified) ? (
            <p className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
              Ownership was confirmed automatically for every chat. Submit to send your business for approval.
            </p>
          ) : null}
          {chats.filter((c) => !c.verified).map((c) => (
            <div key={c.kind} className="space-y-2">
              <Label htmlFor={`code_${c.kind}`}>Setup code for @{c.username}</Label>
              <Input id={`code_${c.kind}`} name={`code_${c.kind}`} inputMode="numeric" maxLength={6} required placeholder="6-digit code" />
            </div>
          ))}
          <div className="space-y-2">
            <Label htmlFor="sampleOffer">Sample offer</Label>
            <p className="text-xs text-muted-foreground">Write one offer the way you want your posts to look, with the real details. The admin uses it to set up your template.</p>
            <textarea id="sampleOffer" name="sampleOffer" required minLength={20} maxLength={3000} rows={8} className="w-full resize-y rounded-xl border border-input bg-background px-3 py-3 text-sm outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-ring/20" placeholder="📢 Tutor needed for Grade 8 Mathematics…" />
          </div>
          <Button type="submit" size="lg" className="w-full">Submit for approval</Button>
        </form>
      )}
    </main>
  );
}

export default function BusinessDone({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <VerifyWithParams searchParams={searchParams} />
    </Suspense>
  );
}

async function VerifyWithParams({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <Verify error={error} />;
}
