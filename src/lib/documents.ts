import 'server-only';
import { pool } from './db';

export const DOCUMENT_KINDS = [
  { key: 'TRANSCRIPT_9_12', label: 'Transcript, grades 9–12', hint: 'One transcript covering the four years' },
  { key: 'MATRIC_8', label: '8th grade matric result', hint: 'Result sheet or photo' },
  { key: 'MATRIC_12', label: '12th grade matric result', hint: 'Result sheet or photo' },
  { key: 'PHOTO', label: 'Profile photo', hint: 'A clear photo of you' },
] as const;

export type DocumentKind = (typeof DOCUMENT_KINDS)[number]['key'];

export const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_BYTES = 8 * 1024 * 1024;

export type DocumentRow = { id: string; kind: DocumentKind; mimeType: string | null; sizeBytes: number | null; createdAt: Date };

export async function activeDocuments(subscriberId: string): Promise<DocumentRow[]> {
  const { rows } = await pool.query<DocumentRow>(
    `SELECT id, kind, "mimeType", "sizeBytes", "createdAt" FROM "TutorDocument"
     WHERE "subscriberId" = $1 AND "deletedAt" IS NULL`,
    [subscriberId],
  );
  return rows;
}
