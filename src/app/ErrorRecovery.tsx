'use client';

import { useEffect } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default function ErrorRecovery({
  reset,
  title = 'This page ran into a problem',
  message = 'Your information is safe. Try loading this page again.',
}: {
  reset: () => void;
  title?: string;
  message?: string;
}) {
  useEffect(() => {
    console.error('A page-level error boundary was displayed.');
  }, []);

  return (
    <main className="mx-auto flex min-h-[55vh] max-w-lg flex-col items-center justify-center px-5 py-12 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
        <AlertTriangle className="h-7 w-7" />
      </div>
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">{message}</p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <RefreshCw className="h-4 w-4" /> Try again
      </button>
      <p className="mt-4 text-xs text-muted-foreground">If this keeps happening, please try again in a few minutes.</p>
    </main>
  );
}
