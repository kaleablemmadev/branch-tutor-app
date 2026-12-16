'use client';

import Link from 'next/link';

import { useMemo, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Search } from 'lucide-react';

export type OfferItem = { id: string; title: string; status: string; subCity: string; postedAt: string; applicants: number; monthlySalaryEtb: number; salaryUnit: string };

const FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'OPEN', label: 'Open' },
  { key: 'CLOSED', label: 'Closed' },
  { key: 'NEEDS_APPLICANTS', label: 'Needs applicants' },
] as const;

// Newest first (the server sends them sorted). Search and status filters apply instantly.
export default function OffersList({ offers }: { offers: OfferItem[] }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['key']>('ALL');
  const [minPay, setMinPay] = useState('');
  const minimumPay = Number(minPay);
  const hasMinimumPay = minPay.trim() !== '' && Number.isFinite(minimumPay) && minimumPay > 0;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return offers.filter((o) => {
      if (filter === 'OPEN' && o.status !== 'OPEN') return false;
      if (filter === 'CLOSED' && o.status === 'OPEN') return false;
      if (filter === 'NEEDS_APPLICANTS' && (o.status !== 'OPEN' || o.applicants > 0)) return false;
      if (hasMinimumPay && o.monthlySalaryEtb < minimumPay) return false;
      if (!q) return true;
      return o.title.toLowerCase().includes(q) || o.subCity.toLowerCase().includes(q);
    });
  }, [offers, query, filter, hasMinimumPay, minimumPay]);

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by title or sub-city"
          className="pl-10"
          aria-label="Search offers"
        />
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Input type="number" min="0" max="1000000" step="100" value={minPay} onChange={(e) => setMinPay(e.target.value)} placeholder="Minimum monthly pay (ETB)" aria-label="Minimum monthly pay in ETB" className="sm:max-w-xs"/>
        {minPay ? <button type="button" onClick={() => setMinPay('')} className="text-sm text-muted-foreground underline underline-offset-4">Clear salary filter</button> : null}
      </div>

      <div role="tablist" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <button
              key={f.key}
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(f.key)}
              className={`shrink-0 whitespace-nowrap rounded-full border px-4 py-1.5 text-sm transition-all duration-200 active:scale-95 ${
                active ? 'border-primary bg-primary text-primary-foreground shadow-sm' : 'border-border bg-card hover:border-primary/50'
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {visible.length === 0 ? (
        <p className="rise py-8 text-center text-sm text-muted-foreground">
          {offers.length === 0 ? 'No offers yet.' : 'No offers match your search.'}
        </p>
      ) : (
        <ul className="space-y-3">
          {visible.map((o, i) => (
            <li key={o.id} className="rise" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
              <Link href={`/business/offers/${o.id}`} className="block">
                <Card className="flex items-center justify-between gap-3 p-4 transition hover:-translate-y-0.5">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{o.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {o.subCity} · {Number(o.monthlySalaryEtb).toLocaleString('en-ET')} ETB/month · {new Date(o.postedAt).toLocaleDateString('en-GB')} · {o.applicants} applicant{o.applicants === 1 ? '' : 's'}
                    </p>
                  </div>
                  <Badge variant={o.status === 'OPEN' ? 'success' : 'secondary'}>{o.status.toLowerCase()}</Badge>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
