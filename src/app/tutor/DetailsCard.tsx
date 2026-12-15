import Link from 'next/link';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { MapPin, BookOpen, Layers, UserRound, Compass, Pencil, Clock, BellRing, FileText } from 'lucide-react';
import type { TutorProfile } from '@/lib/tutors';

function Row({ icon: Icon, label, value }: { icon: React.ComponentType<{ className?: string }>; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground"><Icon className="h-4 w-4" /></span>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate text-sm font-medium">{value}</p>
      </div>
    </div>
  );
}

// The tutor's own details. Shown beside the offers on desktop, and tucked away on phones.
export default function DetailsCard({ profile }: { profile: TutorProfile }) {
  const active = profile.status === 'ACTIVE';
  return (
    <Card>
      <CardContent className="p-4">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-sm font-semibold">My details</p>
          <Badge variant={active ? 'success' : 'warning'} className="gap-1"><BellRing className="h-3 w-3" /> Alerts {active ? 'on' : profile.status.toLowerCase()}</Badge>
        </div>
        <div className="divide-y divide-border">
          <Row icon={MapPin} label="Sub-city" value={profile.subCity} />
          <Row icon={Compass} label="Sefer" value={profile.seferName ?? 'Not set'} />
          <Row icon={Layers} label="Grades" value={profile.grades.join(', ') || 'None'} />
          <Row icon={BookOpen} label="Subjects" value={profile.subjects.join(', ') || 'Any'} />
          <Row icon={UserRound} label="Gender" value={profile.gender ?? 'Not set'} />
        </div>
        {profile.pendingSefer ? (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-300"><Clock className="h-3 w-3" /> Sefer waiting for approval: {profile.pendingSefer}</p>
        ) : null}
        <div className="mt-4 grid gap-2">
          <Button asChild variant="outline" className="w-full">
            <Link href="/register/tutor"><Pencil className="h-4 w-4" /> Edit details</Link>
          </Button>
          <Button asChild variant="ghost" className="w-full">
            <Link href="/tutor/settings"><BellRing className="h-4 w-4" /> Alert settings</Link>
          </Button>
          <Button asChild variant="ghost" className="w-full">
            <Link href="/tutor/documents"><FileText className="h-4 w-4" /> My documents</Link>
          </Button>
          <Button asChild variant="ghost" className="w-full">
            <Link href="/tutor/applications"><FileText className="h-4 w-4" /> My applications</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
