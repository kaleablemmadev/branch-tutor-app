export type CanonicalSubCity =
  | 'Addis Ketema'
  | 'Akaki Kaliti'
  | 'Arada'
  | 'Bole'
  | 'Gulele'
  | 'Kirkos'
  | 'Kolfe Keranio'
  | 'Lemi Kura'
  | 'Lideta'
  | 'Nifas Silk-Lafto'
  | 'Yeka';

const ALIASES: Record<string, CanonicalSubCity> = {
  'addis ketema': 'Addis Ketema',
  'akaki kaliti': 'Akaki Kaliti',
  'akaky kaliti': 'Akaki Kaliti',
  'akaki kality': 'Akaki Kaliti',
  arada: 'Arada',
  bole: 'Bole',
  gulele: 'Gulele',
  gullele: 'Gulele',
  kirkos: 'Kirkos',
  'kolfe keranio': 'Kolfe Keranio',
  'kolfe keraniyo': 'Kolfe Keranio',
  'kolfe keraneo': 'Kolfe Keranio',
  'lemi kura': 'Lemi Kura',
  lemikura: 'Lemi Kura',
  lideta: 'Lideta',
  ledeta: 'Lideta',
  'nifas silk-lafto': 'Nifas Silk-Lafto',
  'nifas silk lafto': 'Nifas Silk-Lafto',
  'nefas silk-lafto': 'Nifas Silk-Lafto',
  'nefas silk lafto': 'Nifas Silk-Lafto',
  yeka: 'Yeka',
};

const NEIGHBOURS: ReadonlyArray<readonly [CanonicalSubCity, CanonicalSubCity]> = [
  ['Addis Ketema', 'Arada'],
  ['Addis Ketema', 'Lideta'],
  ['Arada', 'Lideta'],
  ['Arada', 'Kirkos'],
  ['Lideta', 'Kirkos'],
  ['Gulele', 'Addis Ketema'],
  ['Gulele', 'Arada'],
  ['Gulele', 'Yeka'],
  ['Yeka', 'Arada'],
  ['Yeka', 'Kirkos'],
  ['Yeka', 'Bole'],
  ['Yeka', 'Lemi Kura'],
  ['Lemi Kura', 'Bole'],
  ['Bole', 'Kirkos'],
  ['Bole', 'Nifas Silk-Lafto'],
  ['Bole', 'Akaki Kaliti'],
  ['Nifas Silk-Lafto', 'Kirkos'],
  ['Nifas Silk-Lafto', 'Lideta'],
  ['Nifas Silk-Lafto', 'Kolfe Keranio'],
  ['Nifas Silk-Lafto', 'Akaki Kaliti'],
  ['Kolfe Keranio', 'Gulele'],
  ['Kolfe Keranio', 'Addis Ketema'],
  ['Kolfe Keranio', 'Lideta'],
];

const ADJACENCY = new Map<CanonicalSubCity, Set<CanonicalSubCity>>();
for (const name of Object.values(ALIASES)) ADJACENCY.set(name, new Set());
for (const [a, b] of NEIGHBOURS) {
  ADJACENCY.get(a)!.add(b);
  ADJACENCY.get(b)!.add(a);
}

export function normalizeSubCity(value: string): CanonicalSubCity | null {
  const key = value.trim().toLowerCase().replace(/\\s+/g, ' ');
  return ALIASES[key] ?? null;
}

/** Returns the tutor's own sub-city and its directly bordering sub-cities. */
export function areasNear(subCity: string): string[] {
  const canonical = normalizeSubCity(subCity);
  if (!canonical) return [];
  return [canonical, ...(ADJACENCY.get(canonical) ?? [])];
}
