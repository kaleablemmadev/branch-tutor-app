'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { BellRing, MapPin, Wallet, Ban, Check, WifiOff } from 'lucide-react';
import type { Strings } from '@/lib/i18n';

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
export default function NotificationBar({ t }: { t: Strings }) {
  const [item, setItem] = useState<Item | null>(null);
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [retryAction, setRetryAction] = useState<'apply' | 'far' | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      if (!res.ok) {
        if (res.status === 401) return;
        setLoadError(true);
        return;
      }
      const data = (await res.json()) as { notification: Item | null };
      setOffline(false);
      setLoadError(false);
      setItem((current) => current ?? data.notification);
    } catch {
      setOffline(!navigator.onLine);
      setLoadError(true);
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
    if (!item || busy) return;
    setBusy(true);
    setNote(null);
    setRetryAction(null);
    try {
      const res = await fetch(`/api/notifications/${item.notificationId}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (res.status === 409) {
        setItem(null);
        await load();
        return;
      }
      if (!res.ok) {
        setNote(t.notificationRetry);
        setRetryAction(action);
        return;
      }

      const result = await res.json() as { applied?: string };
      if (action === 'apply') {
        setNote(result.applied === 'unavailable' ? t.applicationUnavailable : t.appliedNote);
      } else {
        setNote(t.tooFarNote);
      }
      setItem(null);
      setTimeout(() => setNote(null), 3000);
      await load();
    } catch {
      setNote(t.notificationRetry);
      setRetryAction(action);
    } finally {
      setBusy(false);
    }
  }

  if (offline || loadError) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        <WifiOff className="h-4 w-4 shrink-0" /> <span className="flex-1">{offline ? t.offlineNote : t.notificationRetry}</span>
        <Button size="sm" variant="outline" onClick={() => load()}>{t.retry}</Button>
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
          <Button variant="outline" disabled={busy} onClick={() => answer('far')}><Ban className="h-4 w-4" /> {t.tooFar}</Button>
          <Button disabled={busy} onClick={() => answer('apply')}><Check className="h-4 w-4" /> {t.apply}</Button>
        </div>
        {note ? <div role="status" className="flex flex-wrap items-center gap-3 text-sm text-amber-700"><span>{note}</span>{retryAction ? <Button size="sm" variant="outline" disabled={busy} onClick={() => answer(retryAction)}>Try again</Button> : null}</div> : null}
      </CardContent>
    </Card>
  );
}
