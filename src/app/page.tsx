import { Suspense } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpenCheck, BriefcaseBusiness, GraduationCap, UsersRound } from 'lucide-react';
import { getStrings } from '@/lib/i18n';
import LanguageToggle from '@/components/LanguageToggle';
import InstallAppButton from '@/components/InstallAppButton';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

const rolesFor = (t: Awaited<ReturnType<typeof getStrings>>['t']) => [
  { href: '/register/tutor', label: t.tutor, hint: 'Discover teaching opportunities that match your skills.', detail: 'Find your next classroom', icon: GraduationCap },
  { href: '/register/business', label: t.business, hint: 'Connect with qualified tutors and grow your learning network.', detail: 'Build your teaching team', icon: BriefcaseBusiness },
  { href: '/register/parent', label: t.parent, hint: 'Find the right learning support for your child.', detail: 'Support their progress', icon: UsersRound },
];

async function HomeContent() {
  const { lang, t } = await getStrings();
  const roles = rolesFor(t);
  return (
    <main className="wide mx-auto max-w-6xl space-y-10 sm:space-y-14">
      <header className="rise flex items-center justify-between">
        <Link href="/" className="inline-flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-sm"><BookOpenCheck className="h-5 w-5" /></span>
          <span><span className="block text-base font-bold tracking-tight">Branch Tutor</span><span className="block text-[11px] font-medium text-muted-foreground">{t.tagline}</span></span>
        </Link>
        <div className="flex items-center gap-2"><InstallAppButton /><Button asChild variant="outline" size="sm"><Link href="/signin">Sign in</Link></Button></div>
      </header>

      <section className="relative isolate overflow-hidden rounded-[2rem] bg-[#0b513b] px-6 py-10 text-white shadow-[0_22px_60px_-28px_rgba(6,78,59,0.7)] sm:px-10 sm:py-14 lg:px-14">
        <div className="pointer-events-none absolute -right-16 -top-20 -z-10 h-80 w-80 rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -right-2 -top-6 -z-10 h-56 w-56 rounded-full border border-white/10" />
        <div className="max-w-3xl space-y-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.jpg" alt="Branch Tutor logo" width={64} height={64} className="h-16 w-16 rounded-2xl bg-white/90 object-cover shadow-lg ring-1 ring-white/30" />
          <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-emerald-50"><BookOpenCheck className="h-3.5 w-3.5" /> A better way to learn together</span>
          <h1 className="text-4xl font-semibold leading-[1.12] tracking-tight sm:text-5xl lg:text-6xl">Great learning starts with the <span className="text-emerald-200">right connection.</span></h1>
          <p className="max-w-2xl text-base leading-7 text-emerald-50/80 sm:text-lg">Branch Tutor brings tutors, families and tutoring businesses into one connected learning community.</p>
        </div>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <a href="#get-started" className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-50">Get started <ArrowRight className="h-4 w-4" /></a>
          <span className="text-xs text-emerald-100/70">One account. Connected through Telegram.</span>
        </div>
      </section>

      <section id="get-started" className="space-y-5">
        <div className="space-y-2">
          <p className="text-sm font-semibold text-primary">Your journey starts here</p>
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t.howUse}</h2>
          <p className="max-w-xl text-sm leading-6 text-muted-foreground">Choose the path that fits you. We will help you get set up in just a few steps.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {roles.map((role, i) => (
            <Link key={role.href} href={role.href} className="rise group block h-full" style={{ animationDelay: `${i * 80}ms` }}>
              <Card className="flex h-full min-h-56 flex-col justify-between rounded-3xl p-5 transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-lg sm:p-6">
                <div className="space-y-5">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent text-accent-foreground transition group-hover:scale-105"><role.icon className="h-6 w-6" /></span>
                  <div className="space-y-2">
                    <h3 className="text-lg font-semibold tracking-tight">{role.label}</h3>
                    <p className="text-sm leading-6 text-muted-foreground">{role.hint}</p>
                  </div>
                </div>
                <div className="mt-6 flex items-center justify-between text-sm font-semibold text-primary"><span>{role.detail}</span><ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></div>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <div className="flex justify-center"><LanguageToggle label={t.language} next={lang === 'am' ? 'en' : 'am'} /></div>
      <footer className="border-t border-border pt-5 text-center text-xs text-muted-foreground">A connected learning community · Branch Tutor</footer>
    </main>
  );
}

export default function Home() {
  return (
    <Suspense fallback={null}>
      <HomeContent />
    </Suspense>
  );
}
