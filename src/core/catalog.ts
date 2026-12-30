import rawCatalog from '../data/catalog.json';
import type {
  EnemyCatalogItem,
  FlagCatalogItem,
  GameCatalog,
  MaterialCatalogItem,
  OrbCatalogItem,
  PerkCatalogItem,
  SpellCatalogItem,
  SpoilerLevel,
} from './types';

export const CATALOG: GameCatalog = rawCatalog as GameCatalog;

export const SPELL_BY_ID = new Map<string, SpellCatalogItem>(
  CATALOG.spells.map((s) => [s.id, s]),
);
export const SPELL_BY_FLAG = new Map<string, SpellCatalogItem>(
  CATALOG.spells.map((s) => [s.flag, s]),
);
export const PERK_BY_ID = new Map<string, PerkCatalogItem>(
  CATALOG.perks.map((p) => [p.id, p]),
);
export const PERK_BY_FLAG = new Map<string, PerkCatalogItem>(
  CATALOG.perks.map((p) => [p.flag, p]),
);
export const ENEMY_BY_ID = new Map<string, EnemyCatalogItem>(
  CATALOG.enemies.map((e) => [e.id, e]),
);
export const MATERIAL_BY_ID = new Map<string, MaterialCatalogItem>(
  CATALOG.materials.map((m) => [m.id, m]),
);
export const FLAG_BY_ID = new Map<string, FlagCatalogItem>(
  CATALOG.flags.map((f) => [f.id, f]),
);
export const ORB_BY_ID = new Map<string, OrbCatalogItem>(
  CATALOG.orbs.map((o) => [o.id, o]),
);

/**
 * Spoiler-safe visibility rule:
 * - When `spoilerSafe` is false, everything is visible.
 * - When `spoilerSafe` is true, items are visible if the player already discovered/unlocked them
 *   in their save, OR if `spoilerLevel === 'none'`.
 */
export function isVisibleUnderSpoilerMode(
  spoilerSafe: boolean,
  spoilerLevel: SpoilerLevel,
  isDiscoveredInSave: boolean,
): boolean {
  if (!spoilerSafe) return true;
  if (isDiscoveredInSave) return true;
  return spoilerLevel === 'none';
}

export function getEnemyDisplayName(enemyId: string): string {
  return ENEMY_BY_ID.get(enemyId)?.name ?? enemyId.replace(/_/g, ' ');
}

export function getSpellDisplayName(spellId: string): string {
  return SPELL_BY_ID.get(spellId)?.name ?? spellId;
}

export function getPerkDisplayName(perkId: string): string {
  return PERK_BY_ID.get(perkId)?.name ?? perkId;
}

export function getMaterialDisplayName(materialId: string): string {
  return MATERIAL_BY_ID.get(materialId)?.name ?? materialId;
}
