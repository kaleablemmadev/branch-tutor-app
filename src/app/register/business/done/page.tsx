import { Suspense } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Send, Shield, CheckCircle2 } from 'lucide-react';

const BOT = process.env.BOT_USERNAME?.replace(/^@/, '') || 'NextTutorBot';

async function Done() {
  return (
    <main className="space-y-6">
      <header className="rise space-y-2">
        <p className="text-sm font-medium text-primary">Business</p>
        <h1 className="text-3xl font-semibold tracking-tight">One last step in Telegram</h1>
        <p className="text-muted-foreground">The bot will confirm you own your group and channel.</p>
      </header>
      <Card>
        <CardContent className="space-y-4 p-5 text-sm">
          <p className="flex gap-3"><Shield className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> Add @{BOT} to your group or channel as an admin, with permission to post.</p>
          <p className="flex gap-3"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> The bot sends a setup code to you privately. Type it in the bot.</p>
        </CardContent>
      </Card>
      <Button asChild size="lg" className="w-full">
        <a href={`https://t.me/${BOT}`} target="_blank" rel="noopener noreferrer"><Send className="h-4 w-4" /> Open the bot</a>
      </Button>
    </main>
  );
}

export default function BusinessDone() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <Done />
    </Suspense>
  );
}
