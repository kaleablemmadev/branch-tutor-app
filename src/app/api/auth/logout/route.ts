import { withApiErrorHandling } from '@/lib/api-handler';
import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/session';

// Clears the session and returns to the home page.
export const POST = withApiErrorHandling(async (req: NextRequest) => {
  const res = NextResponse.redirect(new URL('/', req.url), 303);
  res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 0 });
  return res;
}, 'logout');
