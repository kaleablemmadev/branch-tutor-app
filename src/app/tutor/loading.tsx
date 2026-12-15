export default function TutorLoading() {
  return (
    <main className="wide space-y-6" aria-label="Loading tutor dashboard">
      <header className="space-y-3"><div className="h-4 w-28 animate-pulse rounded bg-muted"/><div className="h-9 w-56 animate-pulse rounded-lg bg-muted"/><div className="h-10 w-full animate-pulse rounded-xl bg-muted"/></header>
      <div className="h-12 w-full animate-pulse rounded-2xl bg-muted"/>
      <div className="space-y-3">
        {Array.from({ length: 5 }, (_, i) => <div key={i} className="space-y-4 rounded-2xl border p-5"><div className="h-5 w-2/3 animate-pulse rounded bg-muted"/><div className="flex gap-2"><div className="h-6 w-20 animate-pulse rounded-full bg-muted"/><div className="h-6 w-24 animate-pulse rounded-full bg-muted"/></div><div className="h-4 w-3/4 animate-pulse rounded bg-muted"/><div className="h-10 w-full animate-pulse rounded-xl bg-muted"/></div>)}
      </div>
    </main>
  );
}
