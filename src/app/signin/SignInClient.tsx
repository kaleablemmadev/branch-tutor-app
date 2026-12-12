'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

type Start = { token: string; telegramUrl: string; expiresInMinutes: number };
type Status = 'idle' | 'starting' | 'waiting' | 'signed_in' | 'expired' | 'error';

const POLL_MS = 2000;

export default function SignInClient({ next }: { next: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<Status>('idle');
  const [start, setStart] = useState<Start | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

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
      timer.current = setInterval(async () => {
        const r = await fetch(`/api/auth/poll?token=${encodeURIComponent(data.token)}`, { cache: 'no-store' });
        const body = (await r.json().catch(() => ({ status: 'error' }))) as { status: string };
        if (body.status === 'signed_in') {
          stopPolling();
          setStatus('signed_in');
          router.replace(next);
        } else if (body.status === 'expired' || body.status === 'invalid') {
          stopPolling();
          setStatus('expired');
        }
      }, POLL_MS);
    } catch {
      setStatus('error');
    }
  }

  return (
    <main className="mx-auto max-w-md space-y-5 p-6">
      <h1 className="text-xl font-semibold">Sign in</h1>
      <p className="text-sm text-gray-600">
        Sign in with your Telegram account. We will open the NextTutor bot, and you tap Confirm there.
      </p>

      {status === 'idle' || status === 'error' || status === 'expired' ? (
        <button onClick={begin} className="w-full rounded-lg bg-black px-4 py-3 text-white">
          {status === 'expired' ? 'Start again' : 'Sign in with Telegram'}
        </button>
      ) : null}

      {status === 'starting' ? <p className="text-sm">Preparing your sign-in link…</p> : null}

      {status === 'waiting' && start ? (
        <div className="space-y-3">
          <a href={start.telegramUrl} target="_blank" rel="noopener noreferrer" className="block w-full rounded-lg bg-black px-4 py-3 text-center text-white">
            Open Telegram to confirm
          </a>
          <p className="text-sm text-gray-600">
            Waiting for your confirmation. This link expires in {start.expiresInMinutes} minutes.
          </p>
        </div>
      ) : null}

      {status === 'expired' ? <p className="text-sm text-red-600">That sign-in link expired. Start again.</p> : null}
      {status === 'error' ? <p className="text-sm text-red-600">Something went wrong. Please try again.</p> : null}
    </main>
  );
}
