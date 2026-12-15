'use client';

import { useState } from 'react';
import { Check, Copy, Link2, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type TutorOption = { id: string; name: string; subCity: string | null; grades: string[]; subjects: string[]; gender: string | null; matchSummary: string; matchScore: number };
type Share = { id: string; subscriberId: string; tutorName: string; responseStatus: string; responseNote: string | null; respondedAt: string | null; expiresAt: string; revokedAt: string | null };

export default function ParentTutorShareManager({ assignmentId, tutors, initialShares, canManage }: {
  assignmentId: string; tutors: TutorOption[]; initialShares: Share[]; canManage: boolean;
}) {
  const [selected, setSelected] = useState('');
  const [shares, setShares] = useState(initialShares);
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const activeTutorIds = new Set(shares.filter((share) => !share.revokedAt && new Date(share.expiresAt).getTime() > Date.now()).map((share) => share.subscriberId));
  const availableTutors = tutors.filter((tutor) => !activeTutorIds.has(tutor.id));

  async function createLink() {
    if (!selected) { setError('Choose a tutor first.'); return; }
    setBusy(true); setError(''); setLink(''); setCopied(false);
    try {
      const response = await fetch(`/api/business/parent-requests/${assignmentId}/tutor-shares`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ subscriberId: selected }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Could not create the link.');
      setLink(`${window.location.origin}/parent/tutor/${data.token}`);
      const tutor = tutors.find((t) => t.id === selected);
      setShares((current) => [{ id: data.id, subscriberId: selected, tutorName: tutor?.name ?? 'Tutor', responseStatus: 'PENDING', responseNote: null, respondedAt: null, expiresAt: data.expiresAt, revokedAt: null }, ...current]);
      setSelected('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally { setBusy(false); }
  }

  async function revoke(shareId: string) {
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/business/parent-requests/${assignmentId}/tutor-shares`, {
        method: 'DELETE', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ shareId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Could not revoke the link.');
      setShares((current) => current.map((share) => share.id === shareId ? { ...share, revokedAt: new Date().toISOString() } : share));
      if (link) setLink('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally { setBusy(false); }
  }

  async function copyLink() {
    if (!link) return;
    try { await navigator.clipboard.writeText(link); setCopied(true); }
    catch { setError('Clipboard access was blocked. Copy the link manually.'); }
  }

  return (
    <section className="space-y-3 rounded-xl border p-4">
      <div><h3 className="font-semibold">Introduce a tutor to the parent</h3><p className="text-xs text-muted-foreground">Tutors are ranked by requested-subject and preferred-gender fit. Each link reveals one tutor only and expires after 14 days. No tutor phone number is shared.</p></div>
      {canManage && availableTutors.length ? <div className="flex flex-col gap-2 sm:flex-row">
        <select value={selected} onChange={(e) => setSelected(e.target.value)} className="h-10 min-w-0 flex-1 rounded-lg border bg-background px-3 text-sm">
          <option value="">Choose a matching tutor</option>
          {availableTutors.map((t) => <option key={t.id} value={t.id}>{t.name} · {t.matchSummary}</option>)}
        </select>
        <Button type="button" onClick={createLink} disabled={busy || !selected} size="sm">{busy ? <Loader2 className="h-4 w-4 animate-spin"/> : <Link2 className="h-4 w-4"/>} Generate link</Button>
      </div> : <p className="text-sm text-muted-foreground">{canManage ? (tutors.length ? 'All matching tutors already have an active introduction link. Revoke an existing link or wait for it to expire before sharing again.' : "No active tutors currently match this request's sub-city and grade.") : "You have view-only access to these tutor introductions."}</p>}
      {error ? <p role="alert" className="text-sm text-rose-600">{error}</p> : null}
      {link ? <div className="space-y-2 rounded-lg bg-muted/50 p-3"><p className="text-xs font-medium">New parent link</p><p className="break-all text-sm">{link}</p><Button type="button" variant="outline" size="sm" onClick={copyLink}>{copied ? <Check className="h-4 w-4"/> : <Copy className="h-4 w-4"/>}{copied ? 'Copied' : 'Copy link'}</Button></div> : null}
      {shares.length ? <ul className="divide-y">{shares.map((share) => {
        const expired = new Date(share.expiresAt).getTime() <= Date.now();
        const inactive = Boolean(share.revokedAt) || expired;
        return <li key={share.id} className="flex items-center justify-between gap-3 py-2">
          <div className="min-w-0"><p className="truncate text-sm font-medium">{share.tutorName}</p><p className="text-xs text-muted-foreground">Parent response: {share.responseStatus.toLowerCase().replace('_',' ')}{share.respondedAt ? ` · ${new Date(share.respondedAt).toLocaleDateString('en-GB')}` : ''} · Expires {new Date(share.expiresAt).toLocaleDateString('en-GB')}</p>{share.responseNote ? <p className="mt-2 whitespace-pre-wrap rounded-md bg-muted/50 p-2 text-sm">Parent note: {share.responseNote}</p> : null}</div>
          <div className="flex shrink-0 items-center gap-2"><Badge variant={inactive ? 'secondary' : share.responseStatus === 'INTERESTED' ? 'success' : 'default'}>{share.revokedAt ? 'revoked' : expired ? 'expired' : share.responseStatus.toLowerCase()}</Badge>{canManage && !inactive ? <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => revoke(share.id)} aria-label="Revoke share link"><X className="h-4 w-4"/></Button> : null}</div>
        </li>;
      })}</ul> : null}
    </section>
  );
}
