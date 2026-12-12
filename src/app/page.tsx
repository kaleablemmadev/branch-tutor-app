import Link from 'next/link';

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold">Branch Tutor</h1>
      <p className="text-sm text-gray-600">Who are you?</p>
      <Link className="rounded-lg bg-black px-4 py-3 text-center text-white" href="/register/tutor">
        I am a tutor
      </Link>
      <Link className="rounded-lg border px-4 py-3 text-center" href="/register/business">
        I am a tutoring business
      </Link>
      <Link className="rounded-lg border px-4 py-3 text-center" href="/register/parent">
        I am a parent
      </Link>
    </main>
  );
}
