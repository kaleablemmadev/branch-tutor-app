'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Link2, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

type Invite = { id: string; createdAt: string; expiresAt: string; revokedAt: string | null; usedAt: string | null };

export default function ExternalTutorInviteManager({ offerId, offerOpen }: { offerId: string; offerOpen: boolean }) {
  const [invites, setInvites] = useState<Invite[]>([]);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const endpoint = `/api/business/offers/${offerId}/external-invites`;

  const refresh = useCallback(async () => {
    const response = await fetch(endpoint);
    if (!response.ok) throw new Error('Could not load invitation links.');
    const data = await response.json() as { invites?: Invite[] };
    setInvites(data.invites ?? []);
  }, [endpoint]);

  useEffect(() => {
    refresh().catch(() => setError('Could not load invitation links.'));
  }, [refresh]);

  async function createInvite() {
    setBusy(true); setError(''); setUrl('');
    try {
      const response = await fetch(endpoint, { method: 'POST' });
      const data = await response.json() as { url?: string; error?: string };
      if (!response.ok || !data.url) throw new Error(data.error ?? 'Could not create link.');
      setUrl(data.url);
      await refresh();
    } catch (e) {
      setError(e instanceof Error && e.message === 'offer_closed' ? 'Reopen this offer before creating an invitation.' : 'Could not create the invitation link.');
    } finally {
      setBusy(false);
    }
  }

  async function revoke(inviteId: string) {
    setBusy(true); setError('');
    try {
      const response = await fetch(endpoint, {
        method: 'DELETE', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ inviteId }),
      });
      if (!response.ok) throw new Error('Could not revoke invitation.');
      await refresh();
    } catch {
      setError('Could not revoke the invitation. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setError('Copy failed. Select and copy the link manually.');
    }
  }

  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Link2 className="h-4 w-4" /> Invite a tutor without an account</CardTitle><p className="text-sm text-muted-foreground">Create a private application link for this offer. Each link accepts one application and expires in 14 days.</p></CardHeader>
      <CardContent className="space-y-4">
        <Button type="button" onClick={createInvite} disabled={busy || !offerOpen}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
          Generate application link
        </Button>
        {!offerOpen ? <p className="text-xs text-muted-foreground">Reopen the offer to generate new invitations.</p> : null}
        {url ? <div className="space-y-2 rounded-xl border bg-muted/30 p-3"><p className="break-all text-sm">{url}</p><Button type="button" variant="outline" size="sm" onClick={copyLink}>{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? 'Copied' : 'Copy link'}</Button><p className="text-xs text-muted-foreground">This is the only time the complete link is shown. Save or share it now.</p></div> : null}
        {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
        {invites.length ? <div className="space-y-2"><div className="flex items-center justify-between"><p className="text-sm font-medium">Recent links</p><Button type="button" size="sm" className="h-8 w-8 p-0" variant="ghost" onClick={() => refresh().catch(() => setError('Refresh failed.'))} aria-label="Refresh invitations"><RefreshCw className="h-4 w-4" /></Button></div><ul className="space-y-2">{invites.map(invite => {
          const state = invite.revokedAt ? 'Revoked' : invite.usedAt ? 'Used' : new Date(invite.expiresAt).getTime() < Date.now() ? 'Expired' : 'Active';
          return <li key={invite.id} className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"><div><p className="font-medium">{state}</p><p className="text-xs text-muted-foreground">Created {new Date(invite.createdAt).toLocaleDateString('en-GB')} · expires {new Date(invite.expiresAt).toLocaleDateString('en-GB')}</p></div>{state === 'Active' ? <Button type="button" size="sm" className="h-8 w-8 p-0" variant="ghost" disabled={busy} onClick={() => revoke(invite.id)} aria-label="Revoke invitation"><Trash2 className="h-4 w-4 text-destructive" /></Button> : null}</li>;
        })}</ul></div> : null}
      </CardContent>
    </Card>
  );
}
