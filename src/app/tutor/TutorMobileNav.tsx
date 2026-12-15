'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell, Bookmark, ClipboardList, Compass, UserRound } from 'lucide-react';

const items = [
  { href: '/tutor', label: 'Explore', icon: Compass },
  { href: '/tutor/saved', label: 'Saved', icon: Bookmark },
  { href: '/tutor/applications', label: 'Applied', icon: ClipboardList },
  { href: '/tutor/notifications', label: 'Alerts', icon: Bell },
  { href: '/tutor/settings', label: 'Profile', icon: UserRound },
];

export default function TutorMobileNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Tutor navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 px-2 pt-2 pb-[max(env(safe-area-inset-bottom),8px)] shadow-[0_-8px_24px_-20px_rgba(0,0,0,.35)] backdrop-blur md:hidden">
      <ul className="mx-auto grid max-w-md grid-cols-5 gap-1">
        {items.map(({ href, label, icon: Icon }) => {
          const active = href === '/tutor' ? pathname === href : pathname === href || pathname.startsWith(href + '/');
          return <li key={href}><Link href={href} aria-current={active ? 'page' : undefined} className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-medium transition ${active ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted'}`}><Icon className="h-4 w-4"/><span>{label}</span></Link></li>;
        })}
      </ul>
    </nav>
  );
}
