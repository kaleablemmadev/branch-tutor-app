'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { CheckCircle2, Send, RotateCw } from 'lucide-react';

type Start = { token: string; telegramUrl: string; expiresInMinutes: number };
type Status = 'idle' | 'starting' | 'waiting' | 'signed_in' | 'expired' | 'error';

const POLL_MS = 2000;

export default function SignInClient({ next }: { next: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<Status>('idle');
  const [start, setStart] = useState<Start | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function stopPolling() {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  }

  useEffect(() => stopPolling, []);

  async function begin() {
    stopPolling();
    setStatus('starting');
    try {
      const res = await fetch('/api/auth/start', { method: 'POST' });
      if (!res.ok) throw new Error('start failed');
      const data = (await res.json()) as Start;
      setStart(data);
      setStatus('waiting');
      const poll = async () => {
        try {
          const r = await fetch(`/api/auth/poll?token=${encodeURIComponent(data.token)}`, { cache: 'no-store' });
          const body = (await r.json().catch(() => ({ status: 'error' }))) as { status: string };
          if (body.status === 'signed_in') {
            stopPolling();
            setStatus('signed_in');
            setTimeout(() => router.replace(next), 900);
            return;
          }
          if (body.status === 'expired' || body.status === 'invalid') {
            stopPolling();
            setStatus('expired');
            return;
          }
        } catch {
          // Keep waiting through brief connection drops; the next poll will retry.
        }
        timer.current = setTimeout(poll, POLL_MS);
      };
      timer.current = setTimeout(poll, POLL_MS);
    } catch {
      setStatus('error');
    }
  }

  return (
    <main className="rise space-y-6">
      <header className="space-y-2">
        <p className="text-sm font-medium text-primary">Branch Tutor</p>
        <h1 className="text-3xl font-semibold tracking-tight">Sign in</h1>
        <p className="text-muted-foreground">Use your Telegram account. You confirm once, in the bot.</p>
      </header>

      <Card>
        <CardContent className="space-y-5 p-6">
          {status === 'idle' || status === 'error' || status === 'expired' ? (
            <>
              <Button size="lg" className="w-full" onClick={begin}>
                <Send className="h-4 w-4" />
                {status === 'expired' ? 'Start again' : 'Sign in with Telegram'}
              </Button>
              {status === 'expired' ? <p className="text-center text-sm text-red-600">That link expired. Start again.</p> : null}
              {status === 'error' ? <p className="text-center text-sm text-red-600">Something went wrong. Please try again.</p> : null}
            </>
          ) : null}

          {status === 'starting' ? <p className="text-center text-sm text-muted-foreground">Preparing your sign-in link…</p> : null}

          {status === 'waiting' && start ? (
            <div className="space-y-4 text-center">
              <a
                href={start.telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="pulse-ring inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-6 font-medium text-primary-foreground transition hover:opacity-90"
              >
                <Send className="h-4 w-4" /> Open Telegram to confirm
              </a>
              <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <RotateCw className="h-3.5 w-3.5 animate-spin" /> Waiting for your confirmation · expires in {start.expiresInMinutes} min
              </p>
            </div>
          ) : null}

          {status === 'signed_in' ? (
            <div className="rise flex flex-col items-center gap-2 py-4 text-center">
              <CheckCircle2 className="h-12 w-12 text-emerald-500" />
              <p className="font-medium">You are signed in</p>
              <p className="text-sm text-muted-foreground">Taking you there…</p>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </main>
  );
}
