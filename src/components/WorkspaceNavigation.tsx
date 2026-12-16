'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Home } from 'lucide-react';

type Props = { root: '/' | '/tutor' | '/business' | '/parent' | '/admin'; label: string };
type NavigationState = { entries: string[]; index: number };

export default function WorkspaceNavigation({ root, label }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const [navigation, setNavigation] = useState<NavigationState>({ entries: [], index: -1 });
  const browserHistoryMove = useRef(false);

  useEffect(() => {
    const markBrowserNavigation = () => { browserHistoryMove.current = true; };
    window.addEventListener('popstate', markBrowserNavigation);
    return () => window.removeEventListener('popstate', markBrowserNavigation);
  }, []);

  useEffect(() => {
    const key = `workspace-navigation:${root}`;
    try {
      const stored = JSON.parse(sessionStorage.getItem(key) || 'null') as NavigationState | null;
      const entries = Array.isArray(stored?.entries)
        ? stored.entries.filter((path) => typeof path === 'string' && (root === '/' || path === root || path.startsWith(root + '/')))
        : [];
      const index = Math.min(Math.max(stored?.index ?? entries.length - 1, -1), entries.length - 1);
      const current = entries[index];
      const browserTarget = browserHistoryMove.current ? entries.lastIndexOf(pathname) : -1;
      browserHistoryMove.current = false;
      const next = current === pathname
        ? { entries, index }
        : browserTarget >= 0
          ? { entries, index: browserTarget }
          : { entries: [...entries.slice(0, index + 1), pathname].slice(-40), index: Math.min(index + 1, 39) };
      sessionStorage.setItem(key, JSON.stringify(next));
      setNavigation(next);
    } catch {
      setNavigation({ entries: [pathname], index: 0 });
    }
  }, [pathname, root]);

  const move = useCallback((direction: -1 | 1) => {
    const targetIndex = navigation.index + direction;
    const target = navigation.entries[targetIndex];
    if (target) {
      const next = { ...navigation, index: targetIndex };
      setNavigation(next);
      try { sessionStorage.setItem(`workspace-navigation:${root}`, JSON.stringify(next)); } catch {}
      router.push(target);
    } else if (direction === -1) {
      router.push(root);
    }
  }, [navigation, root, router]);

  if (root === '/' && ['/tutor', '/business', '/parent', '/admin'].some((prefix) => pathname === prefix || pathname.startsWith(prefix + '/'))) return null;

  const canGoBack = navigation.index > 0 || pathname !== root;
  const canGoForward = navigation.index >= 0 && navigation.index < navigation.entries.length - 1;
  if (pathname === root && !canGoForward) return null;

  const segments = pathname.slice(root.length).split('/').filter(Boolean);
  const current = segments.length ? segments[segments.length - 1].replace(/-/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase()) : label;

  return (
    <div className="sticky top-0 z-30 border-b border-border/70 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex min-h-12 w-full max-w-7xl items-center justify-between gap-2 px-4 py-2 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <button type="button" onClick={() => move(-1)} className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-background px-3 font-medium text-foreground shadow-sm transition hover:border-primary/50 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Go to previous page" disabled={!canGoBack}>
            <ArrowLeft className="h-4 w-4" /><span>Back</span>
          </button>
          <button type="button" onClick={() => move(1)} disabled={!canGoForward} className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-background px-3 font-medium text-foreground shadow-sm transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Go forward">
            <span className="hidden sm:inline">Forward</span><ArrowRight className="h-4 w-4" />
          </button>
          <span className="hidden truncate text-muted-foreground sm:inline">{label}</span>
          <span aria-hidden="true" className="hidden text-muted-foreground sm:inline">/</span>
          <span className="truncate font-semibold text-foreground" aria-current="page">{current}</span>
        </div>
        <Link href={root} aria-label={`Go to ${label} home`} className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-primary transition hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Home className="h-4 w-4" /><span className="hidden sm:inline">Workspace home</span><span className="sm:hidden">Home</span>
        </Link>
      </div>
    </div>
  );
}
