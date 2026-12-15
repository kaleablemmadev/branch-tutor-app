'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { BellRing } from 'lucide-react';

function base64ToUint8(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

// Lets the tutor turn on phone alerts for this browser. Hidden when not supported or already on.
export default function PushOptIn() {
  const [state, setState] = useState<'checking' | 'off' | 'on' | 'unsupported' | 'denied'>('checking');

  useEffect(() => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) {
      setState('unsupported');
      return;
    }
    navigator.serviceWorker.ready.then(async (reg) => {
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? 'on' : Notification.permission === 'denied' ? 'denied' : 'off');
    }).catch(() => setState('off'));
  }, []);

  async function enable() {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return setState('denied');
    const reg = await navigator.serviceWorker.register('/sw.js');
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64ToUint8(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!) as BufferSource,
    });
    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(sub.toJSON()),
    });
    setState(res.ok ? 'on' : 'off');
  }

  if (state === 'unsupported' || state === 'checking') return null;
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-white/70 px-4 py-3 text-sm">
      <span className="flex items-center gap-2"><BellRing className="h-4 w-4 text-primary" />
        {state === 'on' ? 'Phone alerts are on for this browser.' : state === 'denied' ? 'Alerts are blocked in your browser settings.' : 'Get a phone alert for new offers.'}
      </span>
      {state === 'off' ? <Button size="sm" onClick={enable}>Turn on</Button> : null}
    </div>
  );
}
