import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
export default function ApplicationCompletePage() {
  return <main className="mx-auto grid min-h-[70vh] max-w-lg place-items-center px-4"><div className="space-y-4 text-center"><CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" /><h1 className="text-2xl font-semibold">Application submitted</h1><p className="text-sm text-muted-foreground">Your application has been sent to the business. They may contact you using the phone number you provided.</p><Link href="/" className="inline-block text-sm font-medium text-primary underline-offset-4 hover:underline">Back to Branch Tutor</Link></div></main>;
}