import { NextResponse } from 'next/server';
import { withApiErrorHandling } from '@/lib/api-handler';
import { getSession } from '@/lib/session';
import { pool } from '@/lib/db';

export const GET = withApiErrorHandling(async (request: Request) => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const before = params.get('before');
  const beforeId = params.get('beforeId');
  const parsedBefore = before ? new Date(before) : null;
  if (
    (before && (!parsedBefore || !Number.isFinite(parsedBefore.getTime()) || parsedBefore.toISOString() !== before)) ||
    (before && (!beforeId || beforeId.trim().length > 128)) ||
    (!before && beforeId)
  ) return NextResponse.json({ error: 'invalid_cursor' }, { status: 400 });
  const statusRaw = params.get('status') ?? 'ALL';
  const status = ['ALL', 'QUEUED', 'SENT', 'ANSWERED'].includes(statusRaw) ? statusRaw : 'ALL';
  const query = (params.get('q') ?? '').trim().slice(0, 80);
  const minPayRaw = Number(params.get('minPay') ?? 0);
  const minPay = Number.isFinite(minPayRaw) && minPayRaw > 0 ? Math.min(Math.floor(minPayRaw), 1000000) : 0;
  const maxPayRaw = Number(params.get('maxPay') ?? 0);
  const maxPay = Number.isFinite(maxPayRaw) && maxPayRaw > 0 ? Math.min(Math.floor(maxPayRaw), 1000000) : 0;
  const typeRaw = params.get('type') ?? 'ALL';
  const type = ['ALL', 'OFFER', 'PARENT_INTRODUCTION'].includes(typeRaw) ? typeRaw : 'ALL';
  const sinceRaw = params.get('since') ?? 'ALL';
  const sinceDays = ['7','30','90'].includes(sinceRaw) ? Number(sinceRaw) : 0;
  if (minPay > 0 && maxPay > 0 && maxPay < minPay) {
    return NextResponse.json({ error: 'invalid_pay_range' }, { status: 400 });
  }
  const { rows } = await pool.query(
    `SELECT n.id, n.type, n.payload->>'offerId' AS "offerId",
            n.payload->>'gradeLevel' AS "gradeLevel",
            CASE WHEN n.type = 'PARENT_INTRODUCTION' THEN 'Your tutor profile was shared with a parent' ELSE COALESCE(t.title, 'Tutoring offer') END AS title,
            COALESCE(t."subCity", n.payload->>'subCity') AS "subCity",
            t."salaryUnit", t."salaryAmountEtb", t."monthlySalaryEtb", n.status, n."createdAt"
     FROM "AppNotification" n
     JOIN "TelegramSubscriber" s ON s.id = n."subscriberId"
     LEFT JOIN "TutoringOffer" t ON t.id = n.payload->>'offerId'
     WHERE s."telegramId" = $1 AND n.type IN ('OFFER', 'PARENT_INTRODUCTION')
       AND ($2 = 'ALL' OR n.status = $2)
       AND ($3 = '' OR (CASE WHEN n.type = 'PARENT_INTRODUCTION' THEN 'Your tutor profile was shared with a parent' ELSE COALESCE(t.title, 'Tutoring offer') END) ILIKE '%' || $3 || '%'
            OR COALESCE(t."subCity", n.payload->>'subCity', '') ILIKE '%' || $3 || '%'
            OR COALESCE(n.payload->>'gradeLevel', '') ILIKE '%' || $3 || '%')
       AND ($4 = 0 OR (n.type = 'OFFER' AND t."monthlySalaryEtb" >= $4))
       AND ($5 = 0 OR (n.type = 'OFFER' AND t."monthlySalaryEtb" <= $5))
       AND ($6 = 'ALL' OR n.type = $6)
       AND ($7 = 0 OR n."createdAt" >= now() - ($7 * interval '1 day'))
       AND ($8::timestamptz IS NULL OR (n."createdAt", n.id::text) < ($8::timestamptz, $9::text))
     ORDER BY n."createdAt" DESC, n.id::text DESC LIMIT 51`,
    [Number(session.telegramId), status, query, minPay, maxPay, type, sinceDays, before, beforeId],
  );
  const hasMore = rows.length > 50;
  const notifications = hasMore ? rows.slice(0, 50) : rows;
  const last = notifications[notifications.length - 1];
  const nextCursor = hasMore && last ? { before: new Date(last.createdAt).toISOString(), beforeId: String(last.id) } : null;
  return NextResponse.json({ notifications, nextCursor }, { headers: { 'Cache-Control': 'no-store' } });
}, 'mobile-tutor-notifications');
