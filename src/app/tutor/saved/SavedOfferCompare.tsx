'use client';

import { useMemo, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';

type Offer = {
  id: string;
  title: string;
  subCity: string;
  salaryUnit: string;
  salaryAmountEtb: number;
  gradeLevels: string[];
  subjects: string[];
  status: string;
};

export default function SavedOfferCompare({ offers }: { offers: Offer[] }) {
  const [selected, setSelected] = useState<string[]>([]);
  const chosen = useMemo(() => offers.filter((offer) => selected.includes(offer.id)), [offers, selected]);
  function toggle(id: string) {
    setSelected((current) => current.includes(id)
      ? current.filter((item) => item !== id)
      : current.length < 4 ? [...current, id] : current);
  }

  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div>
          <h2 className="font-semibold">Compare saved offers</h2>
          <p className="text-sm text-muted-foreground">Select up to four offers to compare salary, location, grades and subjects side by side.</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {offers.map((offer) => (
            <label key={offer.id} className="flex items-start gap-2 rounded-lg border p-3 text-sm">
              <input type="checkbox" checked={selected.includes(offer.id)} onChange={() => toggle(offer.id)} disabled={!selected.includes(offer.id) && selected.length >= 4} className="mt-1" />
              <span><span className="block font-medium">{offer.title}</span><span className="text-xs text-muted-foreground">{offer.subCity} · {offer.salaryAmountEtb.toLocaleString()} ETB/{offer.salaryUnit === 'HOUR' ? 'hour' : 'month'}</span></span>
            </label>
          ))}
        </div>
        {chosen.length >= 2 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead><tr><th className="p-2 text-muted-foreground">Detail</th>{chosen.map((offer) => <th key={offer.id} className="p-2 font-semibold">{offer.title}</th>)}</tr></thead>
              <tbody className="divide-y">
                <tr><th className="p-2 text-muted-foreground">Status</th>{chosen.map((offer) => <td key={offer.id} className="p-2">{offer.status.toLowerCase()}</td>)}</tr>
                <tr><th className="p-2 text-muted-foreground">Location</th>{chosen.map((offer) => <td key={offer.id} className="p-2">{offer.subCity}</td>)}</tr>
                <tr><th className="p-2 text-muted-foreground">Compensation</th>{chosen.map((offer) => <td key={offer.id} className="p-2">{offer.salaryAmountEtb.toLocaleString()} ETB/{offer.salaryUnit === 'HOUR' ? 'hour' : 'month'}</td>)}</tr>
                <tr><th className="p-2 text-muted-foreground">Grades</th>{chosen.map((offer) => <td key={offer.id} className="p-2">{offer.gradeLevels.join(', ')}</td>)}</tr>
                <tr><th className="p-2 text-muted-foreground">Subjects</th>{chosen.map((offer) => <td key={offer.id} className="p-2">{offer.subjects.join(', ')}</td>)}</tr>
              </tbody>
            </table>
          </div>
        ) : <p className="text-xs text-muted-foreground">{chosen.length === 0 ? 'Choose at least two offers to compare.' : 'Choose one more offer to see the comparison.'}</p>}
        {selected.length >= 4 ? <p className="text-xs text-muted-foreground">Comparison is limited to four offers at a time.</p> : null}
      </CardContent>
    </Card>
  );
}
