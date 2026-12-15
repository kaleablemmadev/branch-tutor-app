export default function WorkspaceLoading() {
  return <main className="wide space-y-6" aria-label="Loading workspace"><header className="space-y-3"><div className="h-4 w-28 animate-pulse rounded bg-muted"/><div className="h-9 w-56 animate-pulse rounded-lg bg-muted"/></header><div className="grid gap-3 sm:grid-cols-2"><div className="h-24 animate-pulse rounded-2xl bg-muted"/><div className="h-24 animate-pulse rounded-2xl bg-muted"/></div><div className="space-y-3">{Array.from({length:4},(_,i)=><div key={i} className="h-32 animate-pulse rounded-2xl border bg-muted/50"/>)}</div></main>;
}
