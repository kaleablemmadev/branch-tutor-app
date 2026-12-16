import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto';

const SESSION_DAYS = 30;

function secret(): string {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) {
    throw new Error('SESSION_SECRET must be set to at least 32 characters.');
  }
  return value;
}

function sign(payload: string): string {
  return createHmac('sha256', secret()).update(payload).digest('base64url');
}

export function createSessionValue(telegramId: string): string {
  if (!/^[1-9]\\d{0,19}$/.test(telegramId) || !Number.isSafeInteger(Number(telegramId))) {
    throw new Error('A valid Telegram user ID is required.');
  }
  const payload = Buffer.from(JSON.stringify({
    tg: telegramId,
    exp: Date.now() + SESSION_DAYS * 864e5,
    n: randomBytes(8).toString('hex'),
  })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function readSessionValue(value: string | undefined): { telegramId: string } | null {
  if (!value || value.length > 2048) return null;
  const parts = value.split('.');
  if (parts.length !== 2) return null;
  const [payload, signature] = parts;
  if (!/^[A-Za-z0-9_-]+$/.test(payload) || !/^[A-Za-z0-9_-]{43}$/.test(signature)) return null;

  try {
    const expected = Buffer.from(sign(payload));
    const given = Buffer.from(signature);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;

    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      tg?: unknown;
      exp?: unknown;
      n?: unknown;
    };
    if (
      typeof data.tg !== 'string' ||
      !/^[1-9]\\d{0,19}$/.test(data.tg) ||
      !Number.isSafeInteger(Number(data.tg)) ||
      typeof data.exp !== 'number' ||
      !Number.isSafeInteger(data.exp) ||
      data.exp <= Date.now() ||
      typeof data.n !== 'string' ||
      !/^[a-f0-9]{16}$/.test(data.n)
    ) return null;

    return { telegramId: data.tg };
  } catch {
    return null;
  }
}
