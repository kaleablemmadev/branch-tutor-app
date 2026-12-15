type PoolError = Error & { code?: string };
type PoolErrorSource = {
  on(event: 'error', listener: (error: PoolError) => void): unknown;
};

const poolsWithListeners = new WeakSet<object>();

// pg emits "error" when an idle client disconnects unexpectedly. Without a listener,
// Node treats the EventEmitter error as uncaught and may terminate the process.
export function attachPostgresPoolErrorListener(
  pool: PoolErrorSource,
  report: (error: PoolError) => void = (error) => {
    console.error('Unexpected PostgreSQL idle-client error:', error.code ?? error.name);
  },
): void {
  if (poolsWithListeners.has(pool)) return;
  poolsWithListeners.add(pool);
  pool.on('error', report);
}
