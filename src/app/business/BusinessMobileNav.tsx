'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, BriefcaseBusiness, PlusCircle, Users } from 'lucide-react';

const items = [
  { href: '/business', label: 'Home', icon: BriefcaseBusiness },
  { href: '/business/offers/new', label: 'New offer', icon: PlusCircle },
  { href: '/business/parent-requests', label: 'Parents', icon: Users },
  { href: '/business/analytics', label: 'Analytics', icon: BarChart3 },
];

export default function BusinessMobileNav() {
  const pathname = usePathname();
  return <nav aria-label="Business navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 px-2 pt-2 pb-[max(env(safe-area-inset-bottom),8px)] backdrop-blur md:hidden"><ul className="mx-auto grid max-w-lg grid-cols-4 gap-1">{items.map(({href,label,icon:Icon})=>{const active=href==='/business'?pathname===href:pathname===href||pathname.startsWith(href+'/');return <li key={href}><Link href={href} aria-current={active?'page':undefined} className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-medium ${active?'bg-primary/10 text-primary':'text-muted-foreground hover:bg-muted'}`}><Icon className="h-4 w-4"/><span>{label}</span></Link></li>;})}</ul></nav>;
}
