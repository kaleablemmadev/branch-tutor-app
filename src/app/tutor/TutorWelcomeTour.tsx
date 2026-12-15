'use client';

import { useEffect, useState } from 'react';
import { BookOpen, Bookmark, Bell, ChevronLeft, ChevronRight, X } from 'lucide-react';

const steps = [
  {
    icon: BookOpen,
    title: 'Find offers that fit',
    description: 'Search by subject, agency or sub-city. Use grade, location and tutor-gender filters to narrow the list.',
  },
  {
    icon: Bookmark,
    title: 'Keep useful offers',
    description: 'Save individual offers and searches so you can return to them without starting over.',
  },
  {
    icon: Bell,
    title: 'Apply and follow up',
    description: 'Apply to suitable offers, respond to queued alerts, and track every application from My applications.',
  },
];

const STORAGE_KEY = 'bt_tutor_tour_completed';

export default function TutorWelcomeTour() {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(STORAGE_KEY) !== '1') setOpen(true);
    } catch {
      setOpen(true);
    }
  }, []);

  function finish() {
    try { window.localStorage.setItem(STORAGE_KEY, '1'); } catch { /* session-only completion */ }
    setOpen(false);
    setStep(0);
  }

  const current = steps[step];
  const Icon = current.icon;

  return (
    <>
      <button type="button" onClick={() => { setStep(0); setOpen(true); }}
        className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-medium transition hover:bg-muted">
        <BookOpen className="h-4 w-4" /> Quick guide
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="tutor-tour-title" className="w-full max-w-md rounded-3xl border bg-background p-6 shadow-2xl">
            <div className="mb-6 flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Getting started · {step + 1} of {steps.length}</p>
              <button type="button" onClick={finish} aria-label="Close guide" className="rounded-full p-2 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
            </div>
            <div className="mb-5 grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary"><Icon className="h-6 w-6" /></div>
            <h2 id="tutor-tour-title" className="text-xl font-semibold">{current.title}</h2>
            <p className="mt-2 min-h-16 text-sm leading-6 text-muted-foreground">{current.description}</p>
            <div className="mt-6 flex items-center gap-1.5">
              {steps.map((item, index) => <span key={item.title} className={`h-1.5 flex-1 rounded-full ${index <= step ? 'bg-primary' : 'bg-muted'}`} />)}
            </div>
            <div className="mt-6 flex items-center justify-between gap-3">
              <button type="button" onClick={finish} className="text-sm text-muted-foreground hover:text-foreground">Skip guide</button>
              <div className="flex gap-2">
                {step > 0 ? <button type="button" onClick={() => setStep((value) => value - 1)} className="inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-sm"><ChevronLeft className="h-4 w-4" /> Back</button> : null}
                {step < steps.length - 1 ? (
                  <button type="button" onClick={() => setStep((value) => value + 1)} className="inline-flex items-center gap-1 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Next <ChevronRight className="h-4 w-4" /></button>
                ) : (
                  <button type="button" onClick={finish} className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Finish</button>
                )}
              </div>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
