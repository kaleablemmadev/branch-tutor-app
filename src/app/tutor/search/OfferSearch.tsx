'use client';

import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import type { Strings } from '@/lib/i18n';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Search, X, Calendar, UserRound, Users, Building2, SlidersHorizontal, Bookmark } from 'lucide-react';

export type OfferCard = {
  id: string;
  title: string;
  gradeLevels: string[];
  subCity: string;
  locationDetail: string | null;
  subjects: string[];
  subject: string | null;
  sessionsPerWeek: number;
  payLabel: string;
  preferredTutorGender: string | null;
  requirements: string | null;
  agencyName: string;
  postedAt: string;
};

type Props = {
  t: Strings;
  offers: OfferCard[];
  grades: readonly string[];
  areas: readonly string[];
  appliedIds: string[];
  savedIds: string[];
  hasPhone: boolean;
};

function ApplyButton({ t, offerId, initiallyApplied, hasPhone }: { t: Strings; offerId: string; initiallyApplied: boolean; hasPhone: boolean }) {
  const [applied, setApplied] = useState(initiallyApplied);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function apply() {
    setBusy(true);
    setError(null);
    const res = await fetch('/api/applications', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ offerId }),
    });
    setBusy(false);
    if (res.ok) { setApplied(true); return; }
    setError('This offer is no longer open to you.');
  }

  if (applied) {
    return <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700">✓ {t.applied}</span>;
  }
  if (!hasPhone) {
    return <a href="/register/tutor" className="text-xs font-medium text-primary underline-offset-4 hover:underline">{t.addPhoneToApply}</a>;
  }
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={apply}
        disabled={busy}
        className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-md shadow-emerald-600/20 transition-all duration-200 hover:-translate-y-px hover:shadow-lg active:scale-[0.97] disabled:opacity-60"
      >
        {busy ? t.applying : t.apply}
      </button>
      {error ? <span className="text-xs text-red-600">{error}</span> : null}
    </div>
  );
}

function SaveButton({ offerId, initiallySaved }: { offerId: string; initiallySaved: boolean }) {
  const [saved, setSaved] = useState(initiallySaved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function toggleSaved() {
    setBusy(true);
    setError(false);
    try {
      const response = await fetch('/api/saved-offers', {
        method: saved ? 'DELETE' : 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ offerId }),
      });
      if (!response.ok) throw new Error('Could not update saved offer');
      setSaved(!saved);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" onClick={toggleSaved} disabled={busy}
        aria-pressed={saved} aria-label={saved ? 'Remove saved offer' : 'Save offer'}
        className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition hover:bg-muted disabled:opacity-50">
        <Bookmark className={`h-3.5 w-3.5 ${saved ? 'fill-current' : ''}`} />
        {saved ? 'Saved' : 'Save'}
      </button>
      {error ? <span className="text-xs text-red-600">Please try again.</span> : null}
    </div>
  );
}

const GENDERS = [
  { key: '', label: 'Any' },
  { key: 'MALE', label: 'Male' },
  { key: 'FEMALE', label: 'Female' },
] as const;

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-full border px-3 py-1 text-xs transition-all duration-200 active:scale-95 ${
        active ? 'border-primary bg-primary text-primary-foreground shadow-sm' : 'border-border bg-card hover:border-primary/50'
      }`}
    >
      {children}
    </button>
  );
}

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

// Filters run on the device, so every change is instant. The rules match the bot's /search:
// grades overlap, sub-city is one of the chosen, and gender matches the offer or accepts any.
export default function OfferSearch({ t, offers, grades, areas, appliedIds, savedIds, hasPhone }: Props) {
  // Offers posted since this device last opened the list. Stored per device, so it only drives a hint.
  const [newCount, setNewCount] = useState(0);
  useEffect(() => {
    try {
      const last = Number(window.localStorage.getItem('bt_last_seen') ?? 0);
      setNewCount(offers.filter((o) => new Date(o.postedAt).getTime() > last).length);
      window.localStorage.setItem('bt_last_seen', String(Date.now()));
    } catch {
      setNewCount(0);
    }
    // Run once per visit, not on every change of the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [query, setQuery] = useState('');
  const [grade, setGrade] = useState<string[]>([]);
  const [area, setArea] = useState<string[]>([]);
  const [gender, setGender] = useState<string>('');
  const deferredQuery = useDeferredValue(query);

  const visible = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return offers.filter((o) => {
      if (grade.length && !o.gradeLevels.some((g) => grade.includes(g))) return false;
      if (area.length && !area.includes(o.subCity)) return false;
      if (gender && o.preferredTutorGender && o.preferredTutorGender !== gender) return false;
      if (!q) return true;
      const haystack = [o.title, o.subCity, o.locationDetail, o.agencyName, o.subject, ...o.subjects, ...o.gradeLevels]
        .filter(Boolean).join(' ').toLowerCase();
      return q.split(/\s+/).every((word) => haystack.includes(word));
    });
  }, [offers, deferredQuery, grade, area, gender]);

  const activeCount = grade.length + area.length + (gender ? 1 : 0);
  const clearAll = () => { setQuery(''); setGrade([]); setArea([]); setGender(''); };

  return (
    <div className="space-y-5">
      {newCount > 0 ? (
        <div className="rise flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span><strong>{newCount}</strong> new since your last visit</span>
        </div>
      ) : null}
      <div className="sticky top-0 z-10 -mx-5 space-y-3 bg-background/90 px-5 pb-3 pt-1 backdrop-blur">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.search}
            className="pl-10 pr-10"
            aria-label="Search offers"
          />
          {query ? (
            <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-accent">
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        <details className="group rounded-2xl border border-border bg-card p-3 open:shadow-sm">
          <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium">
            <span className="flex items-center gap-2"><SlidersHorizontal className="h-4 w-4" /> {t.filters}</span>
            <span className="flex items-center gap-2">
              {activeCount ? <Badge variant="default">{activeCount}</Badge> : null}
              <span className="text-xs text-muted-foreground transition-transform group-open:rotate-180">▾</span>
            </span>
          </summary>
          <div className="mt-4 space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">{t.grades}</p>
              <div className="flex flex-wrap gap-2">
                {grades.map((g) => <Chip key={g} active={grade.includes(g)} onClick={() => setGrade(toggle(grade, g))}>{g}</Chip>)}
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">{t.subCity}</p>
              <div className="flex flex-wrap gap-2">
                {areas.map((a) => <Chip key={a} active={area.includes(a)} onClick={() => setArea(toggle(area, a))}>{a}</Chip>)}
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">{t.tutorGender}</p>
              <div className="flex flex-wrap gap-2">
                {GENDERS.map((g) => <Chip key={g.key || 'any'} active={gender === g.key} onClick={() => setGender(g.key)}>{g.label}</Chip>)}
              </div>
            </div>
            {activeCount || query ? (
              <button type="button" onClick={clearAll} className="text-xs font-medium text-primary underline-offset-4 hover:underline">{t.clearAll}</button>
            ) : null}
          </div>
        </details>

        <p className="text-xs text-muted-foreground" aria-live="polite">
          {visible.length === 0 ? t.nothingMatches : `${visible.length} ${visible.length === 1 ? t.offerSingular : t.offerPlural} · ${t.offerCountNewest}`}
        </p>
      </div>

      {visible.length === 0 ? (
        <div className="rise py-10 text-center">
          <p className="text-sm text-muted-foreground">{t.tryFewer}</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {visible.map((o, i) => (
            <li key={o.id} className="rise" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
              <Card className="space-y-3 p-5 hover:-translate-y-0.5">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-semibold leading-snug"><a href={`/tutor/offers/${o.id}`} className="hover:underline underline-offset-4">{o.title}</a></h3>
                  <Badge variant="success" className="shrink-0">{o.payLabel}</Badge>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <Badge className="gap-1"><Users className="h-3 w-3" /> {o.gradeLevels.join(', ')}</Badge>
                  <Badge className="gap-1"><Calendar className="h-3 w-3" /> {o.sessionsPerWeek}/week</Badge>
                  <Badge className="gap-1"><UserRound className="h-3 w-3" /> {o.preferredTutorGender ?? 'Any'}</Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  {o.subCity}{o.locationDetail ? ` · ${o.locationDetail}` : ''} · {o.subjects.join(', ') || o.subject || 'Subject not specified'}
                </p>
                {o.requirements ? <p className="text-sm">{o.requirements}</p> : null}
                <div className="flex items-center justify-between gap-3 pt-1">
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Building2 className="h-3 w-3" /> {o.agencyName}</p>
                  <div className="flex items-center gap-2">
                    <SaveButton offerId={o.id} initiallySaved={savedIds.includes(o.id)} />
                    <ApplyButton t={t} offerId={o.id} initiallyApplied={appliedIds.includes(o.id)} hasPhone={hasPhone} />
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
