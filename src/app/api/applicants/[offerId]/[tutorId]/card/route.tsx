import { withApiErrorHandling } from '@/lib/api-handler';
import { ImageResponse } from 'next/og';
import { get } from '@vercel/blob';
import { getSession } from '@/lib/session';
import { getApplicant, DOC_LABEL } from '@/lib/applicants';

// A shareable profile card. The phone number is never drawn here unless both sides accepted.
export const GET = withApiErrorHandling(async (_req: Request, { params }: { params: Promise<{ offerId: string; tutorId: string }> }) => {
  const session = await getSession();
  if (!session) return new Response('Sign in first.', { status: 401 });
  const { offerId, tutorId } = await params;
  const a = await getApplicant(offerId, tutorId, Number(session.telegramId));
  if (!a) return new Response('Not found.', { status: 404 });

  let photo: string | null = null;
  const doc = a.documents.find((d) => d.kind === 'PHOTO');
  if (doc) {
    const r = await get(doc.blobPath, { access: 'private' }).catch(() => null);
    if (r && r.statusCode === 200 && r.stream) {
      const buf = Buffer.from(await new Response(r.stream).arrayBuffer());
      photo = `data:${doc.mimeType ?? 'image/jpeg'};base64,${buf.toString('base64')}`;
    }
  }

  const rows: [string, string][] = [
    ['Sub-city', a.subCity ?? 'Not set'],
    ['Sefer', a.seferName ?? 'Not set'],
    ['Grades', a.grades.join(', ') || 'Not set'],
    ['Gender', a.gender ?? 'Not set'],
    ['Documents', a.documents.length ? a.documents.map((d) => DOC_LABEL[d.kind] ?? d.kind).join(' · ') : 'None uploaded'],
  ];
  if (a.phone) rows.push(['Phone', a.phone]);

  return new ImageResponse(
    (
      <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: '#ecfdf5', padding: 56, fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 32 }}>
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="" width={220} height={220} style={{ borderRadius: 32, objectFit: 'cover' }} />
          ) : (
            <div style={{ width: 220, height: 220, borderRadius: 32, background: '#047857', color: 'white', fontSize: 96, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {a.name.charAt(0).toUpperCase()}
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: 22, color: '#047857', letterSpacing: 4 }}>BRANCH TUTOR · APPLICANT</div>
            <div style={{ fontSize: 64, fontWeight: 700, color: '#022c22' }}>{a.name}</div>
            <div style={{ fontSize: 26, color: '#065f46' }}>Status: {a.status.toLowerCase()}</div>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 40, background: 'white', borderRadius: 32, padding: 40 }}>
          {rows.map(([k, v]) => (
            <div key={k} style={{ display: 'flex', fontSize: 28, padding: '10px 0', borderBottom: '1px solid #d1fae5' }}>
              <div style={{ width: 240, color: '#047857' }}>{k}</div>
              <div style={{ color: '#022c22' }}>{v}</div>
            </div>
          ))}
        </div>
      </div>
    ),
    { width: 1080, height: 1080 },
  );
}, 'card');
