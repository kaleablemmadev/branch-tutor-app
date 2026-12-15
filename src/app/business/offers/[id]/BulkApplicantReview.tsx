'use client';

import { useMemo, useState } from 'react';
import { bulkUpdateApplicantStages } from './actions';

type Entry = { id: string; name: string; stage: string };

export default function BulkApplicantReview({
  offerId,
  registered,
  external,
}: {
  offerId: string;
  registered: Entry[];
  external: Entry[];
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [stage, setStage] = useState('REVIEWING');
  const entries = useMemo(
    () => [...registered.map((item) => ({ ...item, key: `t:${item.id}`, kind: 'Registered' })),
      ...external.map((item) => ({ ...item, key: `e:${item.id}`, kind: 'External' }))],
    [registered, external],
  );
  const selectable = entries.filter((item) => !['ACCEPTED', 'REJECTED', 'WITHDRAWN'].includes(item.stage));
  const chosen = selected.filter((key) => selectable.some((item) => item.key === key));

  if (selectable.length < 2) return null;

  return (
    <section className="space-y-3 rounded-2xl border bg-card p-4 sm:p-5">
      <div>
        <h2 className="font-semibold">Bulk review</h2>
        <p className="text-sm text-muted-foreground">Select several applicants and move them to New, Reviewing or Shortlisted. Accepting and rejecting remain individual decisions.</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => setSelected(chosen.length === selectable.length ? [] : selectable.map((item) => item.key))} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
          {chosen.length === selectable.length ? 'Clear selection' : 'Select all pending'}
        </button>
        <span className="text-xs text-muted-foreground" aria-live="polite">{chosen.length} selected</span>
      </div>
      <div className="grid max-h-64 gap-2 overflow-y-auto rounded-xl border p-3 sm:grid-cols-2">
        {selectable.map((item) => (
          <label key={item.key} className="flex min-w-0 items-center gap-2 text-sm">
            <input type="checkbox" checked={chosen.includes(item.key)} onChange={(event) => setSelected((current) => event.target.checked ? (current.length < 100 ? [...current, item.key] : current) : current.filter((key) => key !== item.key))} />
            <span className="min-w-0 flex-1 truncate">{item.name}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{item.kind}</span>
          </label>
        ))}
      </div>
      <form action={bulkUpdateApplicantStages} className="flex flex-col gap-2 sm:flex-row">
        <input type="hidden" name="offerId" value={offerId} />
        {chosen.map((key) => {
          const item = selectable.find((entry) => entry.key === key);
          if (!item) return null;
          return <input key={key} type="hidden" name={item.kind === 'Registered' ? 'tutorIds' : 'externalApplicantIds'} value={item.id} />;
        })}
        <select name="stage" value={stage} onChange={(event) => setStage(event.target.value)} className="h-10 flex-1 rounded-lg border bg-background px-3 text-sm">
          <option value="NEW">Move to New</option>
          <option value="REVIEWING">Move to Reviewing</option>
          <option value="SHORTLISTED">Move to Shortlisted</option>
        </select>
        <button type="submit" disabled={!chosen.length || chosen.length > 100} className="h-10 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50">Update {chosen.length} selected</button>
      </form>
    </section>
  );
}
