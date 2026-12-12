'use client';

import { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Megaphone, Users, Layers, AtSign } from 'lucide-react';

const OPTIONS = [
  { value: 'GROUP', label: 'Telegram group', icon: Users },
  { value: 'CHANNEL', label: 'Telegram channel', icon: Megaphone },
  { value: 'BOTH', label: 'Group and channel', icon: Layers },
] as const;

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="rise space-y-3">
      <div className="flex items-center gap-3">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{n}</span>
        <h2 className="font-medium">{title}</h2>
      </div>
      {children}
    </section>
  );
}

// Shows only the username fields for the chosen destination.
export default function BusinessFields() {
  const [dest, setDest] = useState<'GROUP' | 'CHANNEL' | 'BOTH'>('GROUP');
  const showGroup = dest === 'GROUP' || dest === 'BOTH';
  const showChannel = dest === 'CHANNEL' || dest === 'BOTH';

  return (
    <>
      <Step n={1} title="Business name">
        <Input name="name" required minLength={2} maxLength={100} placeholder="e.g. Bright Minds Tutoring" />
      </Step>

      <Step n={2} title="Where will you post offers?">
        <div className="grid gap-2">
          {OPTIONS.map((o) => (
            <label key={o.value} className="group cursor-pointer">
              <input type="radio" name="destination" value={o.value} checked={dest === o.value} onChange={() => setDest(o.value)} className="peer sr-only" />
              <span className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm transition-all group-hover:border-primary/50 peer-checked:border-primary peer-checked:bg-accent peer-checked:text-accent-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
                <o.icon className="h-4 w-4 opacity-70" /> {o.label}
              </span>
            </label>
          ))}
        </div>
      </Step>

      <Step n={3} title="Your chats">
        <Card>
          <CardContent className="space-y-4 p-4">
            {showGroup ? (
              <div className="space-y-2">
                <Label htmlFor="groupUsername" className="flex items-center gap-2"><AtSign className="h-4 w-4 text-primary" /> Group username</Label>
                <Input id="groupUsername" name="groupUsername" placeholder="@mytutors" required={showGroup} />
              </div>
            ) : null}
            {showChannel ? (
              <div className="space-y-2">
                <Label htmlFor="channelUsername" className="flex items-center gap-2"><AtSign className="h-4 w-4 text-primary" /> Channel username</Label>
                <Input id="channelUsername" name="channelUsername" placeholder="@mytutorsnews" required={showChannel} />
              </div>
            ) : null}
            <p className="text-xs text-muted-foreground">
              Public usernames only. Next, you add the bot as an admin in each one to prove you own it.
            </p>
          </CardContent>
        </Card>
      </Step>

      <Step n={4} title="Owner">
        <div className="space-y-2">
          <Label htmlFor="ownerUsername" className="flex items-center gap-2"><AtSign className="h-4 w-4 text-primary" /> Your Telegram username</Label>
          <Input id="ownerUsername" name="ownerUsername" placeholder="@your_username" required />
          <p className="text-xs text-muted-foreground">Only you, and accounts you add later, can manage this business.</p>
        </div>
      </Step>
    </>
  );
}
