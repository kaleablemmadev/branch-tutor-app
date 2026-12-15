const INTERNAL_ORIGIN = 'https://branch-tutor.invalid';

export function safeInternalPath(value: unknown, fallback = '/tutor'): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') ||
      value.includes('\\') || /[\u0000-\u001f\u007f]/.test(value)) return fallback;
  try {
    const base = new URL(INTERNAL_ORIGIN);
    const target = new URL(value, base);
    if (target.origin !== base.origin) return fallback;
    return target.pathname + target.search + target.hash;
  } catch {
    return fallback;
  }
}
