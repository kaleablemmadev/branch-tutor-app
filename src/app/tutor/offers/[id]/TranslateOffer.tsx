'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';

export default function TranslateOffer({ text }: { text: string }) {
  const [amharic, setAmharic] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/translate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
      const body = (await res.json()) as { text?: string; error?: string };
      if (!res.ok || !body.text) throw new Error(body.error ?? 'Translation unavailable.');
      setAmharic(body.text);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Translation unavailable.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      {amharic ? <p className="rounded-xl bg-muted/50 p-3 text-sm">{amharic}</p> : null}
      {error ? <p className="text-xs text-red-700">{error}</p> : null}
      {!amharic ? <Button type="button" size="sm" variant="outline" onClick={run} disabled={busy}>{busy ? 'Translating…' : 'Show in Amharic'}</Button> : null}
    </div>
  );
}
