'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { BellRing, MapPin, Wallet, Ban, Check, WifiOff } from 'lucide-react';

type Item = {
  notificationId: string;
  offerId: string;
  title: string;
  subCity: string;
  locationDetail: string;
  salaryLabel: string;
  requirements: string | null;
  seferName: string | null;
  remaining: number;
};

// One notification at a time. Items wait on the server while offline and load when the phone is back.
export default function NotificationBar() {
  const [item, setItem] = useState<Item | null>(null);
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { notification: Item | null };
      setOffline(false);
      setItem(data.notification);
    } catch {
      setOffline(true);
    }
  }, []);

  useEffect(() => {
    load();
    const onOnline = () => load();
    const onOffline = () => setOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [load]);

  async function answer(action: 'apply' | 'far') {
    if (!item) return;
    setBusy(true);
    const res = await fetch(`/api/notifications/${item.notificationId}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    setBusy(false);
    if (action === 'apply' && res.ok) setNote('Applied. The agency will review your profile.');
    if (action === 'far' && res.ok) setNote('Got it. We will stop showing offers from that sefer.');
    setItem(null);
    setTimeout(() => setNote(null), 3000);
    await load();
  }

  if (offline) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        <WifiOff className="h-4 w-4" /> You're offline. New offers will appear when you're back online.
      </div>
    );
  }

  if (!item) {
    return note ? (
      <div role="status" className="rise rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{note}</div>
    ) : null;
  }

  return (
    <Card className="rise border-emerald-200 bg-gradient-to-br from-white to-emerald-50/60">
      <CardContent className="space-y-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 text-sm font-medium text-primary"><BellRing className="h-4 w-4" /> New offer</span>
          {item.remaining > 0 ? <Badge variant="secondary">+{item.remaining} more</Badge> : null}
        </div>
        <div>
          <p className="text-lg font-semibold tracking-tight">{item.title}</p>
          {item.seferName ? <p className="text-sm text-muted-foreground">{item.seferName}</p> : null}
        </div>
        <ul className="space-y-1.5 text-sm">
          <li className="flex items-center gap-2"><MapPin className="h-4 w-4 text-primary" /> {item.subCity} · {item.locationDetail}</li>
          <li className="flex items-center gap-2"><Wallet className="h-4 w-4 text-primary" /> {item.salaryLabel}</li>
          {item.requirements ? <li className="text-muted-foreground">Requirements: {item.requirements}</li> : null}
        </ul>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="outline" disabled={busy} onClick={() => answer('far')}><Ban className="h-4 w-4" /> Too far</Button>
          <Button disabled={busy} onClick={() => answer('apply')}><Check className="h-4 w-4" /> Apply</Button>
        </div>
      </CardContent>
    </Card>
  );
}
