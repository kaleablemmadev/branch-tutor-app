import Link from 'next/link';

export default function TutorDone() {
  return (
    <main className="mx-auto max-w-md space-y-3 p-6">
      <h1 className="text-xl font-semibold">You are registered</h1>
      <p className="text-sm text-gray-600">
        Matching offers will reach you on Telegram. You can change your area and grades any time in the bot.
      </p>
      <Link className="inline-block rounded-lg bg-black px-4 py-3 text-white" href="/tutor">Go to my dashboard</Link>
    </main>
  );
}
