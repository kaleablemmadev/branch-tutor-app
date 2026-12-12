import { Suspense } from 'react';
import Link from 'next/link';
import { CheckCircle2, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Send } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export default function TutorDone({ searchParams }: { searchParams: Promise<{ sefer?: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <DoneContent searchParams={searchParams} />
    </Suspense>
  );
}

async function DoneContent({ searchParams }: { searchParams: Promise<{ sefer?: string }> }) {
  const { sefer } = await searchParams;
  const pending = sefer === 'pending';
  const bot = process.env.BOT_USERNAME?.replace(/^@/, '') || 'NextTutorBot';
  return (
    <main className="rise space-y-6 pt-10 text-center">
      <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 dark:bg-emerald-900/40">
        <CheckCircle2 className="h-9 w-9 text-emerald-600 dark:text-emerald-300" />
      </div>
      <h1 className="text-3xl font-semibold tracking-tight">You are registered</h1>
      <p className="text-muted-foreground">Matching offers will reach you on Telegram.</p>
      {pending ? (
        <Card>
          <CardContent className="flex items-center gap-3 p-4 text-left text-sm">
            <Clock className="h-5 w-5 shrink-0 text-amber-500" />
            Your proposed sefer is waiting for admin approval. It will attach to your profile once approved.
          </CardContent>
        </Card>
      ) : null}
      <Button asChild size="lg" className="w-full">
        <a href={`https://t.me/${bot}?start=menu`} target="_blank" rel="noopener noreferrer"><Send className="h-4 w-4" /> Open the bot for alerts</a>
      </Button>
      <Button asChild variant="outline" size="lg" className="w-full"><Link href="/tutor">Go to my dashboard</Link></Button>
    </main>
  );
}
