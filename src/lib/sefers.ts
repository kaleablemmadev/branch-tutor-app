import 'server-only';
import { pool } from './db';

export type SeferOption = { id: string; name: string; subCity: string };

// Approved sefers only, grouped by sub-city in the form. Used to order offers; never for matching.
export async function getApprovedSefers(): Promise<SeferOption[]> {
  const { rows } = await pool.query<SeferOption>(
    `SELECT id, name, "subCity" FROM "Sefer" WHERE status = 'APPROVED' ORDER BY "subCity", name`,
  );
  return rows;
}
