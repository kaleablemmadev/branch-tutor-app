'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Home } from 'lucide-react';

type Props = { root: '/tutor' | '/business' | '/parent' | '/admin'; label: string };

export default function WorkspaceNavigation({ root, label }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const [history, setHistory] = useState<string[]>([]);

  useEffect(() => {
    try {
      const key = `workspace-navigation:${root}`;
      const stored = JSON.parse(sessionStorage.getItem(key) || '[]') as string[];
      const valid = Array.isArray(stored) ? stored.filter((path) => typeof path === 'string' && (path === root || path.startsWith(root + '/'))) : [];
      const next = valid[valid.length - 1] === pathname ? valid : [...valid, pathname];
      const trimmed = next.slice(-40);
      sessionStorage.setItem(key, JSON.stringify(trimmed));
      setHistory(trimmed);
    } catch {
      setHistory([pathname]);
    }
  }, [pathname, root]);

  const goBack = useCallback(() => {
    const currentIndex = history.lastIndexOf(pathname);
    const previous = currentIndex > 0 ? history[currentIndex - 1] : null;
    if (previous && previous !== pathname) {
      const next = history.slice(0, currentIndex);
      setHistory(next);
      try { sessionStorage.setItem(`workspace-navigation:${root}`, JSON.stringify(next)); } catch {}
      router.push(previous);
      return;
    }
    router.push(root);
  }, [history, pathname, root, router]);

  if (pathname === root) return null;

  const segments = pathname.slice(root.length).split('/').filter(Boolean);
  const current = segments.length ? segments[segments.length - 1].replace(/-/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase()) : label;

  return (
    <div className="sticky top-0 z-30 border-b border-border/70 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex min-h-12 w-full max-w-7xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <button type="button" onClick={goBack} className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-background px-3 font-medium text-foreground shadow-sm transition hover:border-primary/50 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Go to previous page">
            <ArrowLeft className="h-4 w-4" /> <span>Back</span>
          </button>
          <span className="truncate text-muted-foreground">{label}</span>
          <span aria-hidden="true" className="text-muted-foreground">/</span>
          <span className="truncate font-semibold text-foreground" aria-current="page">{current}</span>
        </div>
        <Link href={root} aria-label={`Go to ${label} home`} className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-primary transition hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Home className="h-4 w-4" /><span className="hidden sm:inline">Workspace home</span><span className="sm:hidden">Home</span>
        </Link>
      </div>
    </div>
  );
}
