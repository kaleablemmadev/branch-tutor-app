'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';

export default function ApplicantSummary({ offerId, tutorId }: { offerId: string; tutorId: string }) {
  const [summary, setSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/applicant-summary', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ offerId, tutorId }) });
      const body = (await res.json()) as { summary?: string; error?: string };
      if (!res.ok || !body.summary) throw new Error(body.error ?? 'Summary unavailable.');
      setSummary(body.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Summary unavailable.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      {summary ? <p className="rounded-xl bg-muted/50 p-3 text-sm">{summary}</p> : null}
      {error ? <p className="text-xs text-red-700">{error}</p> : null}
      {!summary ? <Button type="button" size="sm" variant="outline" onClick={run} disabled={busy}>{busy ? 'Summarising…' : 'Summarise with AI'}</Button> : null}
    </div>
  );
}
