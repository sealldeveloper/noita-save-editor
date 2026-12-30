export type SpoilerLevel = 'none' | 'mild' | 'secret';

export interface SpellCatalogItem {
  id: string;
  flag: string;
  name: string;
  description: string;
  sprite?: string | null;
  type: string;
  mana: number;
  price: number;
  maxUses: number | null;
  requiresFlag: string | null;
  spoilerLevel: SpoilerLevel;
}

export interface PerkCatalogItem {
  id: string;
  flag: string;
  name: string;
  description: string;
  sprite?: string | null;
  stackable: string;
  oneOff: boolean;
  notInDefaultPool: boolean;
  spoilerLevel: SpoilerLevel;
}

export interface EnemyCatalogItem {
  id: string;
  name: string;
  sprite?: string | null;
  hp: number | null;
  herd: string;
  inProgressMenu: boolean;
  isBoss: boolean;
  spoilerLevel: SpoilerLevel;
}

export interface MaterialCatalogItem {
  id: string;
  name: string;
  tags: string;
  color: string | null;
  liquid: boolean;
  powder: boolean;
  gas: boolean;
}

export interface FlagCatalogItem {
  id: string;
  label: string;
  category:
    | 'spell_unlock'
    | 'orb_progress'
    | 'progress'
    | 'boss'
    | 'essence'
    | 'secret'
    | 'misc'
    | 'other';
  description: string;
  spoilerLevel: SpoilerLevel;
}

export interface OrbCatalogItem {
  id: string;
  orbIndex: number;
  world: 'main' | 'east' | 'west';
  label: string;
  spoilerLevel: SpoilerLevel;
}

export interface GameCatalog {
  version: number;
  spells: SpellCatalogItem[];
  perks: PerkCatalogItem[];
  enemies: EnemyCatalogItem[];
  materials: MaterialCatalogItem[];
  flags: FlagCatalogItem[];
  orbs: OrbCatalogItem[];
}

export interface RunStatsBlock {
  biomes_visited_with_wands: number;
  damage_taken: number;
  dead: number;
  death_count: number;
  'death_pos.x': number;
  'death_pos.y': number;
  enemies_killed: number;
  gold: number;
  gold_all: number;
  gold_infinite: number;
  healed: number;
  heart_containers: number;
  hp: number;
  items: number;
  kicks: number;
  killed_by: string;
  killed_by_extra: string;
  places_visited: number;
  playtime: number;
  playtime_str: string;
  projectiles_shot: number;
  streaks: number;
  teleports: number;
  wands_edited: number;
  world_seed: number;
  [extra: string]: string | number;
}

export interface GameStatsData {
  attrs: Record<string, string>;
  keyValueStats: Record<string, number>;
  session: RunStatsBlock | null;
  highest: RunStatsBlock | null;
  global: RunStatsBlock | null;
  prevBest: RunStatsBlock | null;
  rawXml: string;
}

export interface StreaksData {
  attrs: Record<string, string>;
  rawXml: string;
}

export interface EnemyStatsData {
  enemyId: string;
  deaths: number;
  kills: number;
  playerKills: number;
  playerProjectileCount: number;
  deathMap: Record<string, number>;
  killMap: Record<string, number>;
}

export interface SessionRecord {
  id: string; // e.g. "20261204-215520"
  statsFilename?: string;
  killsFilename?: string;
  buildName?: string;
  stats?: RunStatsBlock;
  biomeBaseline?: RunStatsBlock;
  kills?: {
    deaths: number;
    kills: number;
    playerKills: number;
    playerProjectileCount: number;
    deathMap: Record<string, number>;
    killMap: Record<string, number>;
  };
  rawStatsXml?: string;
  rawKillsXml?: string;
}

export interface WandSpellEntry {
  actionId: string;
  usesRemaining: number;
  permanentlyAttached: boolean;
  slotX: number;
  rawEntityXml?: string;
}

export interface WandData {
  id: string;
  filename?: string; // present for bones_new/*.xml
  name: string;
  uiName: string;
  spriteFile: string;
  shuffleDeckWhenEmpty: boolean;
  actionsPerRound: number;
  fireRateWait: number; // cast delay in frames (60fps)
  reloadTime: number; // recharge time in frames (60fps)
  manaMax: number;
  mana: number;
  manaChargeSpeed: number;
  deckCapacity: number;
  spreadDegrees: number;
  speedMultiplier: number;
  spells: WandSpellEntry[];
  rawXml: string;
}

export interface FlaskItemData {
  id: string;
  entityName: string;
  tags: string;
  slotX: number;
  barrelSize: number;
  materials: Record<string, number>;
  rawXml: string;
}

export interface PlayerData {
  sourcePath: 'player.xml' | 'player.salakieli';
  x: number;
  y: number;
  hp: number; // real HP (Noita internal * 25)
  maxHp: number; // real max HP (Noita internal * 25)
  gold: number;
  goldSpent: number;
  hasReachedInfiniteGold: boolean;
  airInLungs: number;
  airInLungsMax: number;
  damageMultipliers: Record<string, number>;
  wands: WandData[];
  inventorySpells: WandSpellEntry[];
  flasks: FlaskItemData[];
  rawXml: string;
}

export interface FungalShift {
  from: string;
  to: string;
}

export interface WorldStateData {
  sourcePath: 'world_state.xml' | 'world_state.salakieli';
  time: number;
  timeTotal: number;
  dayCount: number;
  rain: number;
  fog: number;
  orbsFoundThisRun: number[];
  flags: string[];
  luaGlobals: Record<string, string>;
  changedMaterials: FungalShift[];
  rawXml: string;
}

export interface SessionNumbersData {
  attrs: Record<string, string>;
  rawXml: string;
}

export interface ModConfigEntry {
  name: string;
  enabled: boolean;
  settingsFoldOpen: boolean;
  workshopItemId: string;
}

export type ModSettingType = 0 | 1 | 2 | 3; // 0=none, 1=bool, 2=number(f64), 3=string
export type ModSettingValue = null | boolean | number | string;

export interface ModSettingEntry {
  key: string;
  valueType: ModSettingType;
  value: ModSettingValue;
  nextValueType: ModSettingType;
  nextValue: ModSettingValue;
}

export interface ModSettingsData {
  version: number;
  entries: ModSettingEntry[];
}

export interface ActiveRunData {
  player: PlayerData | null;
  worldState: WorldStateData | null;
  sessionNumbers: SessionNumbersData | null;
  magicNumbers: SessionNumbersData | null;
  worldFilesCount: number;
  worldBytes: number;
  clearWorldOnExport: boolean;
}

export interface PersistentProgressData {
  flags: string[]; // sorted unique persistent/flags/* names
  orbs: string[]; // sorted unique persistent/orbs_new/* names
  bones: WandData[]; // persistent/bones_new/*.xml
}

export interface NoitaSave {
  label: string;
  rootPrefix: string; // e.g. "save00/" or ""
  loadedAt: string;
  persistent: PersistentProgressData;
  gameStats: GameStatsData | null;
  streaks: StreaksData | null;
  enemyStats: Record<string, EnemyStatsData>;
  sessions: SessionRecord[];
  lastDailyRunSeed: string | null;
  activeRun: ActiveRunData;
  modConfig: ModConfigEntry[];
  modSettings: ModSettingsData | null;
  sharedConfigXml: string | null;
  /** All original files keyed by normalized path relative to save00 (e.g. "world/...", "steam_autocloud.vdf") */
  rawFiles: Map<string, Uint8Array>;
  warnings: string[];
}

export type MergeFlagStrategy = 'union' | 'a' | 'b';
export type MergeStatsStrategy = 'sum' | 'max' | 'a' | 'b';
export type MergeBonesStrategy = 'union_dedup' | 'union_all' | 'a' | 'b';
export type MergeActiveRunStrategy = 'a' | 'b' | 'none';
export type MergeModsStrategy = 'union_prefer_a' | 'union_prefer_b' | 'a' | 'b';

export interface MergeOptions {
  flags: MergeFlagStrategy;
  orbs: MergeFlagStrategy;
  bones: MergeBonesStrategy;
  bonesLimit: number;
  keyValueStats: MergeStatsStrategy;
  globalStats: MergeStatsStrategy;
  highestStats: 'max' | 'a' | 'b';
  enemyStats: MergeStatsStrategy;
  sessions: 'union' | 'a' | 'b';
  dailyRun: 'newer_or_a' | 'a' | 'b' | 'clear';
  activeRun: MergeActiveRunStrategy;
  modConfig: MergeModsStrategy;
  modSettings: MergeModsStrategy;
  sharedConfig: 'a' | 'b';
}

export interface MergeSummary {
  flagsAddedFromA: number;
  flagsAddedFromB: number;
  flagsTotal: number;
  orbsAddedFromA: number;
  orbsAddedFromB: number;
  orbsTotal: number;
  bonesTotal: number;
  bonesDuplicatesSkipped: number;
  enemiesTotal: number;
  sessionsTotal: number;
  keyValueKeysTotal: number;
  modConfigTotal: number;
  modSettingsTotal: number;
  activeRunSource: MergeActiveRunStrategy;
  notes: string[];
}

export interface MergeResult {
  merged: NoitaSave;
  summary: MergeSummary;
}
