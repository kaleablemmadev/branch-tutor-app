'use client';
import type { Strings } from '@/lib/i18n';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Check, Share2, Image as ImageIcon, Bookmark } from 'lucide-react';

export default function OfferActions({ t, offerId, title, initiallyApplied, initiallySaved, isOpen, hasPhone }: {
  t: Strings; offerId: string; title: string; initiallyApplied: boolean; initiallySaved: boolean; isOpen: boolean; hasPhone: boolean;
}) {
  const [applied, setApplied] = useState(initiallyApplied);
  const [saved, setSaved] = useState(initiallySaved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function apply() {
    setBusy(true);
    setError(null);
    const res = await fetch('/api/applications', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ offerId }),
    });
    setBusy(false);
    if (res.ok) setApplied(true);
    else setError(t.offerNoLongerOpen);
  }

  async function toggleSaved() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/saved-offers', {
        method: saved ? 'DELETE' : 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ offerId }),
      });
      if (!res.ok) throw new Error('save failed');
      setSaved(!saved);
    } catch {
      setError('Could not update saved offer. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    const url = `${window.location.origin}/tutor/offers/${offerId}`;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // The share sheet was closed; nothing to do.
    }
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 px-5 py-3 backdrop-blur">
      <div className="mx-auto flex max-w-md items-center gap-3 lg:max-w-3xl">
        <Button type="button" variant="outline" size="lg" onClick={toggleSaved} disabled={busy} aria-pressed={saved}>
          <Bookmark className={`h-4 w-4 ${saved ? 'fill-current' : ''}`} /> {saved ? 'Saved' : 'Save'}
        </Button>
        <Button type="button" variant="outline" size="lg" onClick={share} aria-label={t.share}>
          <Share2 className="h-4 w-4" /> {copied ? t.linkCopied : t.share}
        </Button>
        <a className="hidden sm:inline-flex rounded-xl border px-3 py-2 text-xs font-medium hover:bg-muted"
          href={`https://wa.me/?text=${encodeURIComponent(title + ' ' + window.location.origin + '/tutor/offers/' + offerId)}`} target="_blank" rel="noreferrer">WhatsApp</a>
        <a className="hidden sm:inline-flex rounded-xl border px-3 py-2 text-xs font-medium hover:bg-muted"
          href={`https://t.me/share/url?url=${encodeURIComponent(window.location.origin + '/tutor/offers/' + offerId)}&text=${encodeURIComponent(title)}`} target="_blank" rel="noreferrer">Telegram</a>
        <Button asChild variant="outline" size="lg" aria-label="Download card">
          <a href={`/api/offers/${offerId}/card`} download><ImageIcon className="h-4 w-4" /></a>
        </Button>
        {applied ? (
          <span className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700"><Check className="h-4 w-4" /> {t.applied}</span>
        ) : !isOpen ? (
          <span className="flex-1 text-center text-sm text-muted-foreground">{t.offerClosed}</span>
        ) : !hasPhone ? (
          <Link href="/register/tutor" className="flex-1 text-center text-sm font-medium text-primary underline-offset-4 hover:underline">{t.addPhoneToApply}</Link>
        ) : (
          <Button type="button" size="lg" className="flex-1" onClick={apply} disabled={busy}>{busy ? t.applying : t.apply}</Button>
        )}
      </div>
      {error ? <p role="alert" className="mx-auto max-w-md pt-2 text-center text-xs text-red-600">{error}</p> : null}
    </div>
  );
}
