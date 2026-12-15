'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { checkTutorDocuments, type DocCheck } from './actions';

export function DocumentChecker({ subscriberId }: { subscriberId: string }) {
  const [results, setResults] = useState<DocCheck[] | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="space-y-2">
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={async () => { setBusy(true); try { setResults(await checkTutorDocuments(subscriberId)); } finally { setBusy(false); } }}>
        {busy ? 'Checking…' : 'Check documents with AI'}
      </Button>
      {results?.map((r) => (
        <p key={r.file} className="text-sm">
          <strong>{r.file}:</strong> {'error' in r ? r.error : `${r.readable ? 'readable' : 'not readable'}, ${r.looksLikeResult ? 'looks like a result sheet' : 'does not look like a result sheet'}. ${r.note}`}
        </p>
      ))}
    </div>
  );
}
