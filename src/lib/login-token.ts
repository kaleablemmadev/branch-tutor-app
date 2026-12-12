import 'server-only';
import { createHash, randomBytes } from 'node:crypto';

export const LOGIN_TOKEN_MINUTES = 5;

export function newLoginToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashLoginToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function isWellFormedToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{20,64}$/.test(token);
}
