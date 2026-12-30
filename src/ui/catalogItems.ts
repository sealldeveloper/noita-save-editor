import { CATALOG } from '../core';

// Progress is keyed by ID. Repeated catalog records edit the same unlock and counter.
function byId<T extends { id: string }>(rows: T[]) {
  const entries = new Map<string, T>();
  for (const row of rows) if (!entries.has(row.id)) entries.set(row.id, row);
  return Array.from(entries.values());
}

export const spells = byId(CATALOG.spells);
export const perks = byId(CATALOG.perks).map((perk) => {
  const conflicting = CATALOG.perks.some(
    (other) => other.id === perk.id && other.stackable !== perk.stackable,
  );
  return conflicting ? { ...perk, stackable: '—' } : perk;
});

export const typeName = (type: string) => type.toLowerCase().replaceAll('_', ' ');
