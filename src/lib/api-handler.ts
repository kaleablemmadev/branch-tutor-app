import { NextResponse } from 'next/server';

type AsyncRouteHandler<Args extends unknown[]> = (...args: Args) => Promise<NextResponse>;

/**
 * Keeps unexpected server errors from leaking implementation details into API responses.
 * Safe to wrap every route handler; it never retries writes automatically.
 */
export function withApiErrorHandling<Args extends unknown[]>(
  handler: AsyncRouteHandler<Args>,
  routeName: string,
): (...args: Args) => Promise<NextResponse> {
  return async (...args: Args) => {
    try {
      return await handler(...args);
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Unknown server error';
      console.error(`[api:${routeName}] Request failed:`, detail);
      return NextResponse.json(
        {
          error: 'server_error',
          message: 'We couldn’t complete that request. Please try again.',
          retryable: true,
        },
        {
          status: 500,
          headers: { 'Cache-Control': 'no-store' },
        },
      );
    }
  };
}
