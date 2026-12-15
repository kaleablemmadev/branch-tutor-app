'use client';

import { useMemo, useState } from 'react';
import type { Applicant } from '@/lib/applicants';

type Candidate = Pick<Applicant,
  'tutorId' | 'name' | 'subCity' | 'seferName' | 'grades' | 'subjects' | 'availability' | 'gender' |
  'pipelineStage' | 'appliedAt' | 'documents' | 'tutorConfirmedAt' | 'ownerConfirmedAt'
>;

export default function ApplicantComparison({ applicants }: { applicants: Candidate[] }) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selected = useMemo(
    () => selectedIds.map((id) => applicants.find((applicant) => applicant.tutorId === id)).filter((item): item is Candidate => Boolean(item)),
    [applicants, selectedIds],
  );

  function toggle(id: string) {
    setSelectedIds((current) => current.includes(id)
      ? current.filter((item) => item !== id)
      : current.length < 3 ? [...current, id] : current);
  }

  if (applicants.length < 2) return null;

  const rows: { label: string; value: (candidate: Candidate) => string }[] = [
    { label: 'Pipeline stage', value: (a) => a.pipelineStage.toLowerCase().replaceAll('_', ' ') },
    { label: 'Sub-city', value: (a) => a.subCity ?? 'Not provided' },
    { label: 'Sefer', value: (a) => a.seferName ?? 'Not provided' },
    { label: 'Grades', value: (a) => a.grades.length ? a.grades.join(', ') : 'Not provided' },
    { label: 'Subjects', value: (a) => a.subjects.length ? a.subjects.join(', ') : 'Not provided' },
    { label: 'Weekly availability', value: (a) => a.availability.length ? a.availability.map((slot) => `${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][slot.dayOfWeek] ?? 'Day'} ${slot.startTime}–${slot.endTime}`).join(' · ') : 'Not provided' },
    { label: 'Gender', value: (a) => a.gender ?? 'Not provided' },
    { label: 'Documents', value: (a) => a.documents.length ? a.documents.map((doc) => doc.kind.replaceAll('_', ' ')).join(', ') : 'None uploaded' },
    { label: 'Applied', value: (a) => new Date(a.appliedAt).toLocaleDateString('en-GB') },
    { label: 'Tutor confirmed', value: (a) => a.tutorConfirmedAt ? 'Yes' : 'Not yet' },
    { label: 'Agency confirmed', value: (a) => a.ownerConfirmedAt ? 'Yes' : 'Not yet' },
  ];

  return (
    <section className="space-y-3 rounded-2xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold">Compare applicants</h2>
          <p className="text-sm text-muted-foreground">Select up to three registered tutors to review their application details side by side.</p>
        </div>
        <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium">{selected.length}/3 selected</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {applicants.map((applicant) => {
          const checked = selectedIds.includes(applicant.tutorId);
          return (
            <label key={applicant.tutorId} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm transition ${checked ? 'border-primary bg-accent' : 'hover:bg-muted/60'}`}>
              <input
                type="checkbox"
                checked={checked}
                disabled={!checked && selectedIds.length >= 3}
                onChange={() => toggle(applicant.tutorId)}
              />
              <span>{applicant.name}</span>
            </label>
          );
        })}
      </div>
      {selected.length >= 2 ? (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="bg-muted/60">
              <tr>
                <th className="w-36 p-3 font-medium text-muted-foreground">Criteria</th>
                {selected.map((candidate) => <th key={candidate.tutorId} className="p-3 font-semibold">{candidate.name}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row) => (
                <tr key={row.label}>
                  <th className="p-3 font-medium text-muted-foreground">{row.label}</th>
                  {selected.map((candidate) => <td key={candidate.tutorId} className="p-3 align-top">{row.value(candidate)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="rounded-xl bg-muted/40 p-3 text-sm text-muted-foreground" aria-live="polite">
          {selected.length === 1 ? 'Select one more tutor to see the comparison.' : 'Choose at least two tutors to compare.'}
        </p>
      )}
    </section>
  );
}
