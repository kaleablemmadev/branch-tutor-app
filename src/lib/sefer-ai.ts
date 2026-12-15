import 'server-only';
import { geminiJson } from './gemini';

// Normalises a sefer name so spelling variants of the same name compare equal.
export function normalizeSeferName(name: string): string {
  return name
    .normalize('NFC')
    .toLowerCase()
    .replace(/[​-‍﻿]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export type SeferDecision =
  | { decision: 'MATCH'; seferId: string; reason: string }
  | { decision: 'NEW'; reason: string }
  | { decision: 'ASK'; reason: string };

type ExistingSefer = { id: string; name: string };

// Exact (normalised) match is decided without AI. Anything else goes to Gemini,
// and the AI result is only trusted if it names a real existing sefer.
export async function decideSefer(proposedName: string, existing: ExistingSefer[]): Promise<SeferDecision> {
  const target = normalizeSeferName(proposedName);
  if (!target) return { decision: 'ASK', reason: 'Name is empty after cleaning.' };

  const exact = existing.find((s) => normalizeSeferName(s.name) === target);
  if (exact) return { decision: 'MATCH', seferId: exact.id, reason: 'Same name as an existing sefer.' };

  const ai = await geminiJson<{ decision: string; seferId?: string | null; reason?: string }>(
    `You classify a tutoring sefer (a local learning centre or school area) name for a registry.
Existing sefers in this sub-city (JSON): ${JSON.stringify(existing)}
Proposed name: ${JSON.stringify(proposedName)}

Answer only with JSON: {"decision":"MATCH"|"NEW"|"ASK","seferId":string|null,"reason":string}.
- MATCH: the proposed name is a spelling, transliteration or abbreviation of one existing sefer. Set seferId to its id.
- NEW: it is clearly a different sefer not in the list.
- ASK: you are not sure. Use this when in doubt.
Never invent an id. Keep the reason under 20 words.`,
  );

  if (!ai) return { decision: 'ASK', reason: 'AI unavailable; admin to decide.' };
  const reason = (ai.reason ?? '').slice(0, 200);
  if (ai.decision === 'MATCH' && ai.seferId && existing.some((s) => s.id === ai.seferId)) {
    return { decision: 'MATCH', seferId: ai.seferId, reason };
  }
  if (ai.decision === 'NEW') return { decision: 'NEW', reason };
  return { decision: 'ASK', reason: reason || 'Unclear; admin to decide.' };
}

// Drafts names and short info for a sub-city's starting sefer list. Nothing is saved here.
export async function draftInitialSefers(subCity: string, count: number): Promise<{ name: string; info: string }[]> {
  const out = await geminiJson<{ sefers: { name: string; info: string }[] }>(
    `List up to ${count} real, well-known tutoring sefers (local learning centres or school areas) in ${subCity}, Addis Ababa, Ethiopia.
Answer only with JSON: {"sefers":[{"name":string,"info":string}]}. Use the commonly used name in English. Info is one short sentence. If you are not sure a place exists, leave it out. Do not invent places.`,
  );
  return (out?.sefers ?? [])
    .filter((s) => s && typeof s.name === 'string' && s.name.trim().length > 1)
    .slice(0, count)
    .map((s) => ({ name: s.name.trim().slice(0, 120), info: String(s.info ?? '').trim().slice(0, 300) }));
}
