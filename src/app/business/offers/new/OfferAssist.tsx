'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

type Draft = Partial<Record<'subCity' | 'subjects' | 'requirements' | 'locationDetail' | 'sessionsPerWeek' | 'sessionHours', string | number | null>>;

// Writes draft values into the existing form fields. The owner reviews and submits as usual.
export default function OfferAssist() {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  // Reads the current form values and asks the rule-based salary check.
  async function checkSalary() {
    const val = (name: string) => document.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`)?.value ?? '';
    const res = await fetch('/api/offers/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subCity: val('subCity'), salaryUnit: val('salaryUnit'), salaryAmountEtb: val('salaryAmountEtb') }) });
    const body = (await res.json().catch(() => ({ warnings: [] }))) as { warnings?: string[] };
    setWarnings(body.warnings ?? []);
  }

  async function draft() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/ai/offer-draft', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ note }) });
      const body = (await res.json()) as { draft?: Draft; error?: string };
      if (!res.ok || !body.draft) throw new Error(body.error ?? 'Could not draft the offer.');
      let filled = 0;
      for (const [key, value] of Object.entries(body.draft)) {
        if (value === null || value === undefined || value === '') continue;
        const field = document.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(`[name="${key}"]`);
        if (!field) continue;
        field.value = String(value);
        field.dispatchEvent(new Event('input', { bubbles: true }));
        field.dispatchEvent(new Event('change', { bubbles: true }));
        filled++;
      }
      void checkSalary();
      setMessage(filled ? `Filled ${filled} field${filled === 1 ? '' : 's'}. Check them before you post.` : 'The note did not include details I could fill in.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
      <p className="text-sm font-medium">Write it in a sentence or two</p>
      <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} placeholder="e.g. Grade 9 maths tutor needed in Bole, 3 sessions a week, 2 hours each, female preferred" aria-label="Offer note"/>
      {warnings.map((w) => <p key={w} className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{w}</p>)}
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground" aria-live="polite">{message}</p>
        <Button type="button" onClick={draft} disabled={busy || note.trim().length < 10}>{busy ? 'Drafting…' : 'Fill the form'}</Button>
      </div>
    </div>
  );
}
