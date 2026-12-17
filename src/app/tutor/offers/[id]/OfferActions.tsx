'use client';
import type { Strings } from '@/lib/i18n';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
  const router = useRouter();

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

  // "Too far" hides the whole sefer from this tutor, the same as the bot and the search list.
  async function tooFar() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/sefer-exclusions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ offerId }),
      });
      if (!res.ok) throw new Error('too far failed');
      router.push('/tutor');
    } catch {
      setError('Could not save this decision. Please try again.');
      setBusy(false);
    }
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

  function shareWhatsApp() {
    const url = `${window.location.origin}/tutor/offers/${offerId}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(title + ' ' + url)}`, '_blank', 'noopener,noreferrer');
  }

  function shareTelegram() {
    const url = `${window.location.origin}/tutor/offers/${offerId}`;
    window.open(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`, '_blank', 'noopener,noreferrer');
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
        <Button type="button" variant="outline" size="sm" onClick={shareWhatsApp} className="hidden sm:inline-flex">WhatsApp</Button>
        <Button type="button" variant="outline" size="sm" onClick={shareTelegram} className="hidden sm:inline-flex">Telegram</Button>
        <Button asChild variant="outline" size="lg" aria-label="Download card">
          <a href={`/api/offers/${offerId}/card`} download><ImageIcon className="h-4 w-4" /></a>
        </Button>
        {!applied && isOpen ? (
          <Button type="button" variant="outline" size="lg" onClick={tooFar} disabled={busy} className="hidden sm:inline-flex">Too far</Button>
        ) : null}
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
