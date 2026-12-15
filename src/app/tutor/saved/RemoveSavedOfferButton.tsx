'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function RemoveSavedOfferButton({ offerId }: { offerId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function remove() {
    setBusy(true);
    setError(false);
    try {
      const response = await fetch('/api/saved-offers', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ offerId }),
      });
      if (!response.ok) throw new Error('Could not remove saved offer');
      router.refresh();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return <span className="inline-flex flex-col items-start gap-1"><button type="button" onClick={remove} disabled={busy} className="text-xs font-medium text-muted-foreground underline-offset-4 hover:text-destructive hover:underline disabled:opacity-50">{busy ? 'Removing…' : 'Remove saved offer'}</button>{error ? <span role="alert" className="text-xs text-destructive">Could not remove. Try again.</span> : null}</span>;
}
