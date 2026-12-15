'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Upload, CheckCircle2, Loader2, Eye } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

type Props = { kind: string; label: string; hint: string; docId: string | null; uploadedAt: string | null };

export default function UploadSlot({ kind, label, hint, docId, uploadedAt }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null);
    setBusy(true);
    const form = new FormData();
    form.set('kind', kind);
    form.set('file', file);
    try {
      const res = await fetch('/api/documents', { method: 'POST', body: form });
      if (!res.ok) {
        const messages: Record<string, string> = {
          type: 'Please upload a JPG, PNG or WebP image.',
          size: 'The image must be 8 MB or smaller.',
          signin: 'Please sign in again.',
        };
        const body = (await res.json().catch(() => ({ error: '' }))) as { error?: string };
        setError(messages[body.error ?? ''] ?? 'Upload failed. Please try again.');
        return;
      }
      router.refresh();
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-0">
      <CardContent className="flex items-center gap-4 p-4">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${docId ? 'bg-emerald-100 text-emerald-700' : 'bg-accent text-accent-foreground'}`}>
          {docId ? <CheckCircle2 className="h-5 w-5" /> : <Upload className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">{label}</p>
          <p className="text-xs text-muted-foreground">{hint}</p>
          {uploadedAt ? <p className="mt-1 text-xs text-muted-foreground">Uploaded {new Date(uploadedAt).toLocaleDateString('en-GB')}</p> : null}
          {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : null}
        </div>
        <div className="flex flex-col items-end gap-2">
          {docId ? <Badge variant="success">Saved</Badge> : <Badge variant="secondary">Missing</Badge>}
          <div className="flex gap-2">
            {docId ? (
              <a href={`/api/documents/${docId}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1 rounded-lg border border-border px-3 text-xs hover:border-emerald-300">
                <Eye className="h-3.5 w-3.5" /> View
              </a>
            ) : null}
            <label className={`inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground transition hover:opacity-90 ${busy ? 'pointer-events-none opacity-60' : ''}`}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              {docId ? 'Replace' : 'Upload'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={busy}
                className="sr-only"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.currentTarget.value = ''; }}
              />
            </label>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
