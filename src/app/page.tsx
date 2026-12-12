import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { GraduationCap, Briefcase, Users, ChevronRight } from 'lucide-react';

const roles = [
  { href: '/register/tutor', label: 'I am a tutor', hint: 'Get matching offers on Telegram', icon: GraduationCap },
  { href: '/register/business', label: 'I run a business', hint: 'Post tutoring offers', icon: Briefcase },
  { href: '/register/parent', label: 'I am a parent', hint: 'Request a tutor for your child', icon: Users },
];

export default function Home() {
  return (
    <main className="space-y-8">
      <header className="rise space-y-2">
        <p className="text-sm font-medium text-primary">Branch Tutor</p>
        <h1 className="text-3xl font-semibold tracking-tight">Who are you?</h1>
        <p className="text-muted-foreground">Pick one to get started. It takes about a minute.</p>
      </header>
      <div className="space-y-3">
        {roles.map((r, i) => (
          <Link key={r.href} href={r.href} className="rise block" style={{ animationDelay: `${i * 80}ms` }}>
            <Card className="flex items-center gap-4 p-5 hover:-translate-y-0.5 hover:border-primary/40">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-accent text-accent-foreground">
                <r.icon className="h-5 w-5" />
              </span>
              <span className="flex-1">
                <span className="block font-medium">{r.label}</span>
                <span className="block text-sm text-muted-foreground">{r.hint}</span>
              </span>
              <ChevronRight className="h-5 w-5 text-muted-foreground" />
            </Card>
          </Link>
        ))}
      </div>
    </main>
  );
}
