export type TutorNotificationFilters = {
  status: 'ALL' | 'QUEUED' | 'SENT' | 'ANSWERED';
  query: string;
  minPay: number;
  maxPay: number;
  type: 'ALL' | 'OFFER' | 'PARENT_INTRODUCTION';
  sinceDays: 0 | 7 | 30 | 90;
};

type ParseResult =
  | { ok: true; filters: TutorNotificationFilters }
  | { ok: false; error: 'invalid_status' | 'invalid_pay_range' | 'invalid_pay' | 'invalid_type' | 'invalid_since' };

function parsePay(value: string | null): number | null {
  if (value === null || value.trim() === '') return 0;
  if (!/^\d+$/.test(value.trim())) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 && parsed <= 1_000_000 ? parsed : null;
}

export function parseTutorNotificationFilters(params: URLSearchParams): ParseResult {
  const statusRaw = params.get('status') ?? 'ALL';
  if (!['ALL', 'QUEUED', 'SENT', 'ANSWERED'].includes(statusRaw)) {
    return { ok: false, error: 'invalid_status' };
  }

  const typeRaw = params.get('type') ?? 'ALL';
  if (!['ALL', 'OFFER', 'PARENT_INTRODUCTION'].includes(typeRaw)) {
    return { ok: false, error: 'invalid_type' };
  }

  const sinceRaw = params.get('since') ?? 'ALL';
  if (!['ALL', '7', '30', '90'].includes(sinceRaw)) {
    return { ok: false, error: 'invalid_since' };
  }

  const minPay = parsePay(params.get('minPay'));
  const maxPay = parsePay(params.get('maxPay'));
  if (minPay === null || maxPay === null) return { ok: false, error: 'invalid_pay' };
  if (minPay > 0 && maxPay > 0 && maxPay < minPay) {
    return { ok: false, error: 'invalid_pay_range' };
  }

  return {
    ok: true,
    filters: {
      status: statusRaw as TutorNotificationFilters['status'],
      query: (params.get('q') ?? '').trim().slice(0, 80),
      minPay,
      maxPay,
      type: typeRaw as TutorNotificationFilters['type'],
      sinceDays: sinceRaw === 'ALL' ? 0 : Number(sinceRaw) as 7 | 30 | 90,
    },
  };
}
