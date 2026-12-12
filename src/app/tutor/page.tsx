import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { getTutorProfile } from '@/lib/tutors';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { MapPin, BookOpen, Layers, UserRound, BellRing, Compass, Pencil, Clock } from 'lucide-react';

function Row({ icon: Icon, label, value }: { icon: React.ComponentType<{ className?: string }>; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground"><Icon className="h-4 w-4" /></span>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="font-medium">{value}</p>
      </div>
    </div>
  );
}

async function TutorHome() {
  const session = await getSession();
  if (!session) redirect('/signin?next=/tutor');

  const profile = await getTutorProfile(Number(session.telegramId));
  if (!profile) redirect('/register/tutor');

  const active = profile.status === 'ACTIVE';
  const firstName = profile.firstName ?? 'there';

  return (
    <main className="space-y-6">
      <header className="rise space-y-1">
        <p className="text-sm font-medium text-primary">Branch Tutor</p>
        <h1 className="text-3xl font-semibold tracking-tight">Hi, {firstName}</h1>
        <div className="flex flex-wrap gap-2 pt-1">
          <Badge variant={active ? 'success' : 'warning'} className="gap-1">
            <BellRing className="h-3 w-3" /> Alerts {active ? 'on' : profile.status.toLowerCase()}
          </Badge>
          {profile.pendingSefer ? <Badge variant="warning" className="gap-1"><Clock className="h-3 w-3" /> Sefer pending</Badge> : null}
        </div>
      </header>

      <Card className="rise" style={{ animationDelay: '80ms' }}>
        <CardContent className="divide-y divide-border p-5">
          <Row icon={MapPin} label="Sub-city" value={profile.subCity} />
          <Row icon={Compass} label="Sefer" value={profile.seferName ?? 'Not set'} />
          <Row icon={Layers} label="Grades" value={profile.grades.join(', ') || 'None'} />
          <Row icon={BookOpen} label="Subjects" value={profile.subjects.join(', ') || 'Any'} />
          <Row icon={UserRound} label="Gender" value={profile.gender ?? 'Not set'} />
        </CardContent>
      </Card>

      <div className="rise grid gap-3" style={{ animationDelay: '160ms' }}>
        <Button asChild size="lg" className="w-full">
          <Link href="/tutor/search">Search open offers</Link>
        </Button>
        <Button asChild variant="outline" size="lg" className="w-full">
          <Link href="/register/tutor"><Pencil className="h-4 w-4" /> Edit area, sefer or grades</Link>
        </Button>
      </div>
    </main>
  );
}

export default function TutorPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <TutorHome />
    </Suspense>
  );
}
