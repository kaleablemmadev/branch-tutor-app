import Link from 'next/link';
import { Suspense } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function ParentDone() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <Done />
    </Suspense>
  );
}

async function Done() {
  return (
    <main className="rise space-y-6 pt-10 text-center">
      <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 dark:bg-emerald-900/40">
        <CheckCircle2 className="h-9 w-9 text-emerald-600 dark:text-emerald-300" />
      </div>
      <h1 className="text-3xl font-semibold tracking-tight">Request sent</h1>
      <p className="text-muted-foreground">Agencies will contact you directly. You will hear from them on the contact you gave.</p>
      <Button asChild size="lg" className="w-full"><Link href="/">Back to start</Link></Button>
    </main>
  );
}
