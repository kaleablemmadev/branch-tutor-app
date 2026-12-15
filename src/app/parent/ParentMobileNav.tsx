'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell, ClipboardList, PlusCircle, UserRound } from 'lucide-react';

const items = [
  { href: '/parent', label: 'Requests', icon: ClipboardList },
  { href: '/parent/notifications', label: 'Updates', icon: Bell },
  { href: '/register/parent', label: 'New request', icon: PlusCircle },
  { href: '/parent/settings', label: 'Profile', icon: UserRound },
];

export default function ParentMobileNav() {
  const pathname = usePathname();
  if (pathname.startsWith('/parent/tutor/')) return null;
  return <nav aria-label="Parent navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 px-2 pt-2 pb-[max(env(safe-area-inset-bottom),8px)] backdrop-blur md:hidden"><ul className="mx-auto grid max-w-md grid-cols-4 gap-1">{items.map(({ href,label,icon:Icon }) => {const active=href==='/parent' ? pathname==='/parent' : pathname===href || pathname.startsWith(href+'/');return <li key={label}><Link href={href} aria-current={active?'page':undefined} className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-medium ${active?'bg-primary/10 text-primary':'text-muted-foreground hover:bg-muted'}`}><Icon className="h-4 w-4"/><span>{label}</span></Link></li>;})}</ul></nav>;
}
