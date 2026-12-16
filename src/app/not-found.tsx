import Link from 'next/link';
import { ArrowLeft, SearchX } from 'lucide-react';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[55vh] max-w-lg flex-col items-center justify-center px-5 py-12 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground"><SearchX className="h-7 w-7" /></div>
      <h1 className="text-xl font-semibold">We couldn’t find that page</h1>
      <p className="mt-2 text-sm text-muted-foreground">The link may be old, or the page may have moved.</p>
      <Link href="/" className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground"><ArrowLeft className="h-4 w-4" /> Back to Branch Tutor</Link>
    </main>
  );
}
