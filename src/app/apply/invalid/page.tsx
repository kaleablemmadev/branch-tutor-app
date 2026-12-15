import Link from 'next/link';
export default function InvalidApplicationLinkPage() {
  return <main className="mx-auto grid min-h-[70vh] max-w-lg place-items-center px-4"><div className="space-y-4 text-center"><h1 className="text-2xl font-semibold">This application link is unavailable</h1><p className="text-sm text-muted-foreground">It may have expired, been revoked, or already been used. Ask the business for a new invitation link.</p><Link href="/" className="inline-block text-sm font-medium text-primary underline-offset-4 hover:underline">Back to Branch Tutor</Link></div></main>;
}