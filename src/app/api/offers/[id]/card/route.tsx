import { withApiErrorHandling } from '@/lib/api-handler';
import { ImageResponse } from 'next/og';
import { pool } from '@/lib/db';
import { getSession } from '@/lib/session';

// A shareable card for one open offer. No agency contact or tutor data is included.
export const GET = withApiErrorHandling(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const session = await getSession();
  if (!session) return new Response('Sign in first.', { status: 401 });
  const { id } = await params;
  const { rows } = await pool.query<{
    title: string; subCity: string; gradeLevels: string[]; salaryUnit: string; salaryAmountEtb: number;
    sessionsPerWeek: number; agencyName: string;
  }>(
    `SELECT t.title, t."subCity", t."gradeLevels", t."salaryUnit", t."salaryAmountEtb", t."sessionsPerWeek", o.name AS "agencyName"
     FROM "TutoringOffer" t JOIN "Organization" o ON o.id = t."organizationId"
     WHERE t.id = $1 AND o.status IN ('ACTIVE', 'TRIAL')`,
    [id],
  );
  const o = rows[0];
  if (!o) return new Response('Not found.', { status: 404 });
  const pay = `${Number(o.salaryAmountEtb).toLocaleString()} ETB ${o.salaryUnit === 'HOUR' ? 'per hour' : 'per month'}`;

  return new ImageResponse(
    (
      <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', padding: 72, background: 'linear-gradient(135deg, #ecfdf5, #ccfbf1)', fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', fontSize: 26, letterSpacing: 6, color: '#047857' }}>BRANCH TUTOR · NEW OFFER</div>
        <div style={{ display: 'flex', fontSize: 68, fontWeight: 700, color: '#022c22', marginTop: 40, lineHeight: 1.1 }}>{o.title}</div>
        <div style={{ display: 'flex', fontSize: 34, color: '#065f46', marginTop: 36 }}>{o.subCity}</div>
        <div style={{ display: 'flex', fontSize: 34, color: '#065f46', marginTop: 12 }}>{o.gradeLevels.join(', ')}</div>
        <div style={{ display: 'flex', fontSize: 40, fontWeight: 700, color: '#047857', marginTop: 36 }}>{pay} · {o.sessionsPerWeek} sessions/week</div>
        <div style={{ display: 'flex', marginTop: 'auto', fontSize: 28, color: '#065f46' }}>Posted by {o.agencyName}</div>
      </div>
    ),
    { width: 1080, height: 1080 },
  );
}, 'card');
