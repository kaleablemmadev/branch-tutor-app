import 'server-only';
import { Pool } from 'pg';
import { attachPostgresPoolErrorListener } from './pg-pool-errors';

// One pool per server process. Same database the Telegram bot uses (DATABASE_URL, set in Vercel).
const globalForPg = globalThis as unknown as { pgPool?: Pool };

export const pool =
  globalForPg.pgPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 5,
    connectionTimeoutMillis: 5000,
    keepAlive: true,
  });

attachPostgresPoolErrorListener(pool);

if (process.env.NODE_ENV !== 'production') globalForPg.pgPool = pool;
