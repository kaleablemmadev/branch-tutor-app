'use client';

import { useState } from 'react';

type Candidate = {
  id: string;
  fullName: string;
  subCity: string;
  grades: string[];
  subjects: string[];
  gender: string | null;
  experience: string | null;
  message: string | null;
  pipelineStage: string;
  createdAt: Date | string;
};

export default function ExternalApplicantComparison({ applicants }: { applicants: Candidate[] }) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  if (applicants.length < 2) return null;
  const selected = selectedIds.map((id) => applicants.find((item) => item.id === id)).filter((item): item is Candidate => Boolean(item));
  function toggle(id: string) {
    setSelectedIds((current) => current.includes(id)
      ? current.filter((item) => item !== id)
      : current.length < 3 ? [...current, id] : current);
  }
  const rows: { label: string; value: (candidate: Candidate) => string }[] = [
    { label: 'Stage', value: (a) => a.pipelineStage.toLowerCase().replaceAll('_', ' ') },
    { label: 'Sub-city', value: (a) => a.subCity || 'Not provided' },
    { label: 'Grades', value: (a) => a.grades.length ? a.grades.join(', ') : 'Not provided' },
    { label: 'Subjects', value: (a) => a.subjects.length ? a.subjects.join(', ') : 'Not provided' },
    { label: 'Gender', value: (a) => a.gender ?? 'Not provided' },
    { label: 'Experience', value: (a) => a.experience ?? 'Not provided' },
    { label: 'Message', value: (a) => a.message ?? 'Not provided' },
    { label: 'Applied', value: (a) => new Date(a.createdAt).toLocaleDateString('en-GB') },
  ];
  return (
    <section className="space-y-3 rounded-2xl border bg-card p-4 sm:p-5">
      <div>
        <h2 className="font-semibold">Compare external applicants</h2>
        <p className="text-sm text-muted-foreground">Select up to three external applicants to compare their teaching profile and experience.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {applicants.map((applicant) => {
          const checked = selectedIds.includes(applicant.id);
          return <label key={applicant.id} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm transition ${checked ? 'border-primary bg-accent' : 'hover:bg-muted/60'}`}>
            <input type="checkbox" checked={checked} disabled={!checked && selectedIds.length >= 3} onChange={() => toggle(applicant.id)} />
            <span>{applicant.fullName}</span>
          </label>;
        })}
      </div>
      {selected.length >= 2 ? (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="bg-muted/60"><tr><th className="w-36 p-3 font-medium text-muted-foreground">Criteria</th>{selected.map((candidate) => <th key={candidate.id} className="p-3 font-semibold">{candidate.fullName}</th>)}</tr></thead>
            <tbody className="divide-y">{rows.map((row) => <tr key={row.label}><th className="p-3 font-medium text-muted-foreground">{row.label}</th>{selected.map((candidate) => <td key={candidate.id} className="whitespace-pre-wrap p-3 align-top">{row.value(candidate)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : <p className="rounded-xl bg-muted/40 p-3 text-sm text-muted-foreground" aria-live="polite">{selected.length === 1 ? 'Select one more applicant to compare.' : 'Choose at least two external applicants to compare.'}</p>}
    </section>
  );
}
