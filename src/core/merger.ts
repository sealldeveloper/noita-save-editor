import { wandFingerprint } from './parsers/persistent';
import { createEmptyRunStatsBlock, formatPlaytime } from './parsers/stats';
import type {
  EnemyStatsData,
  GameStatsData,
  MergeOptions,
  MergeResult,
  MergeStatsStrategy,
  ModConfigEntry,
  ModSettingEntry,
  ModSettingsData,
  NoitaSave,
  RunStatsBlock,
  SessionRecord,
  StreaksData,
  WandData,
} from './types';

export const DEFAULT_MERGE_OPTIONS: MergeOptions = {
  flags: 'union',
  orbs: 'union',
  bones: 'union_dedup',
  bonesLimit: 40,
  keyValueStats: 'sum',
  globalStats: 'sum',
  highestStats: 'max',
  enemyStats: 'sum',
  sessions: 'union',
  dailyRun: 'newer_or_a',
  activeRun: 'a',
  modConfig: 'union_prefer_a',
  modSettings: 'union_prefer_a',
  sharedConfig: 'a',
};

function mergeNumberMaps(
  a: Record<string, number>,
  b: Record<string, number>,
  strategy: MergeStatsStrategy,
): Record<string, number> {
  if (strategy === 'a') return { ...a };
  if (strategy === 'b') return { ...b };
  const out: Record<string, number> = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const va = a[k] ?? 0;
    const vb = b[k] ?? 0;
    out[k] = strategy === 'sum' ? va + vb : Math.max(va, vb);
  }
  return out;
}

function mergeRunStatsBlock(
  a: RunStatsBlock | null,
  b: RunStatsBlock | null,
  mode: 'sum' | 'max' | 'a' | 'b',
): RunStatsBlock | null {
  if (mode === 'a') return a ? { ...a } : null;
  if (mode === 'b') return b ? { ...b } : null;
  if (!a && !b) return null;
  if (!a) return { ...b! };
  if (!b) return { ...a };

  const out = createEmptyRunStatsBlock();
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if (k === 'playtime_str') continue;
    const va = a[k];
    const vb = b[k];
    if (typeof va === 'number' || typeof vb === 'number') {
      const na = typeof va === 'number' ? va : 0;
      const nb = typeof vb === 'number' ? vb : 0;
      if (k === 'death_pos.x' || k === 'death_pos.y' || k === 'world_seed') {
        out[k] = na || nb;
      } else if (k === 'gold_infinite' || k === 'dead') {
        out[k] = Math.max(na, nb);
      } else {
        out[k] = mode === 'sum' ? na + nb : Math.max(na, nb);
      }
    } else {
      out[k] = (va as string) || (vb as string) || '';
    }
  }
  const pt = typeof out.playtime === 'number' ? out.playtime : 0;
  out.playtime_str = formatPlaytime(pt);
  return out;
}

function mergeGameStats(
  a: GameStatsData | null,
  b: GameStatsData | null,
  opts: MergeOptions,
): GameStatsData | null {
  if (!a && !b) return null;
  const baseA = a ?? {
    attrs: { DEBUG_FIXED_STATS: '0', DEBUG_HOW_MANY_RESETS: '0', STATS_VERSION: '4', session_dead: '0' },
    keyValueStats: {},
    session: null,
    highest: null,
    global: null,
    prevBest: null,
    rawXml: '',
  };
  const baseB = b ?? {
    attrs: baseA.attrs,
    keyValueStats: {},
    session: null,
    highest: null,
    global: null,
    prevBest: null,
    rawXml: '',
  };

  const session =
    opts.activeRun === 'a'
      ? baseA.session
        ? { ...baseA.session }
        : null
      : opts.activeRun === 'b'
        ? baseB.session
          ? { ...baseB.session }
          : null
        : null;

  return {
    attrs: { ...(opts.activeRun === 'b' ? baseB.attrs : baseA.attrs) },
    keyValueStats: mergeNumberMaps(baseA.keyValueStats, baseB.keyValueStats, opts.keyValueStats),
    session,
    highest: mergeRunStatsBlock(baseA.highest, baseB.highest, opts.highestStats),
    global: mergeRunStatsBlock(baseA.global, baseB.global, opts.globalStats),
    prevBest: mergeRunStatsBlock(baseA.prevBest, baseB.prevBest, opts.highestStats),
    rawXml: '',
  };
}

function mergeStreaks(
  a: StreaksData | null,
  b: StreaksData | null,
  opts: MergeOptions,
): StreaksData | null {
  if (!a && !b) return null;
  if (!a) return { attrs: { ...b!.attrs }, rawXml: '' };
  if (!b) return { attrs: { ...a.attrs }, rawXml: '' };
  const ca = Number(a.attrs.current_streak_count ?? '0') || 0;
  const cb = Number(b.attrs.current_streak_count ?? '0') || 0;
  const chosen = opts.highestStats === 'a' ? ca : opts.highestStats === 'b' ? cb : Math.max(ca, cb);
  return {
    attrs: {
      ...(opts.activeRun === 'b' ? b.attrs : a.attrs),
      current_streak_count: String(chosen),
    },
    rawXml: '',
  };
}

function mergeEnemyStats(
  a: Record<string, EnemyStatsData>,
  b: Record<string, EnemyStatsData>,
  strategy: MergeStatsStrategy,
): Record<string, EnemyStatsData> {
  if (strategy === 'a') {
    const out: Record<string, EnemyStatsData> = {};
    for (const [k, v] of Object.entries(a)) {
      out[k] = { ...v, deathMap: { ...v.deathMap }, killMap: { ...v.killMap } };
    }
    return out;
  }
  if (strategy === 'b') {
    const out: Record<string, EnemyStatsData> = {};
    for (const [k, v] of Object.entries(b)) {
      out[k] = { ...v, deathMap: { ...v.deathMap }, killMap: { ...v.killMap } };
    }
    return out;
  }
  const out: Record<string, EnemyStatsData> = {};
  const ids = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const id of ids) {
    const ea = a[id];
    const eb = b[id];
    if (ea && !eb) {
      out[id] = { ...ea, deathMap: { ...ea.deathMap }, killMap: { ...ea.killMap } };
    } else if (!ea && eb) {
      out[id] = { ...eb, deathMap: { ...eb.deathMap }, killMap: { ...eb.killMap } };
    } else if (ea && eb) {
      const comb = (x: number, y: number) => (strategy === 'sum' ? x + y : Math.max(x, y));
      out[id] = {
        enemyId: id,
        deaths: comb(ea.deaths, eb.deaths),
        kills: comb(ea.kills, eb.kills),
        playerKills: comb(ea.playerKills, eb.playerKills),
        playerProjectileCount: comb(ea.playerProjectileCount, eb.playerProjectileCount),
        deathMap: mergeNumberMaps(ea.deathMap, eb.deathMap, strategy),
        killMap: mergeNumberMaps(ea.killMap, eb.killMap, strategy),
      };
    }
  }
  return out;
}

function mergeBones(
  a: WandData[],
  b: WandData[],
  strategy: MergeOptions['bones'],
  limit: number,
): { bones: WandData[]; duplicatesSkipped: number } {
  const cloneWand = (w: WandData): WandData => ({
    ...w,
    spells: w.spells.map((s) => ({ ...s })),
  });

  if (strategy === 'a') return { bones: a.map(cloneWand), duplicatesSkipped: 0 };
  if (strategy === 'b') return { bones: b.map(cloneWand), duplicatesSkipped: 0 };

  const result: WandData[] = [];
  const seenFingerprints = new Set<string>();
  const usedFilenames = new Set<string>();
  let duplicatesSkipped = 0;

  const tryAdd = (w: WandData) => {
    if (limit > 0 && result.length >= limit) return;
    const fp = wandFingerprint(w);
    if (strategy === 'union_dedup' && seenFingerprints.has(fp)) {
      duplicatesSkipped++;
      return;
    }
    seenFingerprints.add(fp);
    const cloned = cloneWand(w);
    let fn = cloned.filename || `item${10000 + result.length}.xml`;
    let salt = 1;
    while (usedFilenames.has(fn)) {
      fn = `item${10000 + result.length}_${salt++}.xml`;
    }
    usedFilenames.add(fn);
    cloned.filename = fn;
    cloned.id = fn.replace(/\.xml$/i, '');
    result.push(cloned);
  };

  for (const w of a) tryAdd(w);
  for (const w of b) tryAdd(w);
  return { bones: result, duplicatesSkipped };
}

function mergeSessions(
  a: SessionRecord[],
  b: SessionRecord[],
  strategy: MergeOptions['sessions'],
): SessionRecord[] {
  if (strategy === 'a') return a.map((s) => ({ ...s }));
  if (strategy === 'b') return b.map((s) => ({ ...s }));
  const map = new Map<string, SessionRecord>();
  for (const s of a) map.set(s.id, { ...s });
  for (const s of b) {
    const existing = map.get(s.id);
    if (!existing) {
      map.set(s.id, { ...s });
    } else {
      map.set(s.id, {
        ...existing,
        statsFilename: existing.statsFilename ?? s.statsFilename,
        killsFilename: existing.killsFilename ?? s.killsFilename,
        buildName: existing.buildName ?? s.buildName,
        stats: existing.stats ?? s.stats,
        biomeBaseline: existing.biomeBaseline ?? s.biomeBaseline,
        kills: existing.kills ?? s.kills,
        rawStatsXml: existing.rawStatsXml ?? s.rawStatsXml,
        rawKillsXml: existing.rawKillsXml ?? s.rawKillsXml,
      });
    }
  }
  return Array.from(map.values()).sort((x, y) => y.id.localeCompare(x.id));
}

function mergeModConfig(
  a: ModConfigEntry[],
  b: ModConfigEntry[],
  strategy: MergeOptions['modConfig'],
): ModConfigEntry[] {
  if (strategy === 'a') return a.map((m) => ({ ...m }));
  if (strategy === 'b') return b.map((m) => ({ ...m }));
  const primary = strategy === 'union_prefer_a' ? a : b;
  const secondary = strategy === 'union_prefer_a' ? b : a;
  const out: ModConfigEntry[] = primary.map((m) => ({ ...m }));
  const seen = new Set(out.map((m) => m.name));
  for (const m of secondary) {
    if (!seen.has(m.name)) {
      seen.add(m.name);
      out.push({ ...m });
    }
  }
  return out;
}

function mergeModSettings(
  a: ModSettingsData | null,
  b: ModSettingsData | null,
  strategy: MergeOptions['modSettings'],
): ModSettingsData | null {
  if (strategy === 'a') return a ? { version: a.version, entries: a.entries.map((e) => ({ ...e })) } : null;
  if (strategy === 'b') return b ? { version: b.version, entries: b.entries.map((e) => ({ ...e })) } : null;
  if (!a && !b) return null;
  if (!a) return { version: b!.version, entries: b!.entries.map((e) => ({ ...e })) };
  if (!b) return { version: a.version, entries: a.entries.map((e) => ({ ...e })) };

  const primary = strategy === 'union_prefer_a' ? a : b;
  const secondary = strategy === 'union_prefer_a' ? b : a;
  const map = new Map<string, ModSettingEntry>();
  for (const e of secondary.entries) map.set(e.key, { ...e });
  for (const e of primary.entries) map.set(e.key, { ...e });
  const entries = Array.from(map.values()).sort((x, y) => x.key.localeCompare(y.key));
  return { version: Math.max(a.version, b.version), entries };
}

export function mergeNoitaSaves(
  saveA: NoitaSave,
  saveB: NoitaSave,
  partialOptions: Partial<MergeOptions> = {},
): MergeResult {
  const opts: MergeOptions = { ...DEFAULT_MERGE_OPTIONS, ...partialOptions };
  const notes: string[] = [];

  // 1. Flags
  const setA = new Set(saveA.persistent.flags);
  const setB = new Set(saveB.persistent.flags);
  let mergedFlags: string[];
  let flagsAddedFromA = 0;
  let flagsAddedFromB = 0;

  if (opts.flags === 'a') {
    mergedFlags = [...saveA.persistent.flags];
    flagsAddedFromA = mergedFlags.length;
  } else if (opts.flags === 'b') {
    mergedFlags = [...saveB.persistent.flags];
    flagsAddedFromB = mergedFlags.length;
  } else {
    const union = new Set([...setA, ...setB]);
    mergedFlags = Array.from(union).sort();
    for (const f of setA) if (!setB.has(f)) flagsAddedFromA++;
    for (const f of setB) if (!setA.has(f)) flagsAddedFromB++;
  }

  // 2. Orbs
  const orbA = new Set(saveA.persistent.orbs);
  const orbB = new Set(saveB.persistent.orbs);
  let mergedOrbs: string[];
  let orbsAddedFromA = 0;
  let orbsAddedFromB = 0;

  if (opts.orbs === 'a') {
    mergedOrbs = [...saveA.persistent.orbs];
    orbsAddedFromA = mergedOrbs.length;
  } else if (opts.orbs === 'b') {
    mergedOrbs = [...saveB.persistent.orbs];
    orbsAddedFromB = mergedOrbs.length;
  } else {
    const union = new Set([...orbA, ...orbB]);
    mergedOrbs = Array.from(union).sort((x, y) => {
      const nx = Number(x);
      const ny = Number(y);
      if (Number.isFinite(nx) && Number.isFinite(ny)) return nx - ny;
      return x.localeCompare(y);
    });
    for (const o of orbA) if (!orbB.has(o)) orbsAddedFromA++;
    for (const o of orbB) if (!orbA.has(o)) orbsAddedFromB++;
  }

  // 3. Bones
  const { bones, duplicatesSkipped } = mergeBones(
    saveA.persistent.bones,
    saveB.persistent.bones,
    opts.bones,
    opts.bonesLimit,
  );

  // 4. Stats & Sessions
  const gameStats = mergeGameStats(saveA.gameStats, saveB.gameStats, opts);
  const streaks = mergeStreaks(saveA.streaks, saveB.streaks, opts);
  const enemyStats = mergeEnemyStats(saveA.enemyStats, saveB.enemyStats, opts.enemyStats);
  const sessions = mergeSessions(saveA.sessions, saveB.sessions, opts.sessions);

  // 5. Daily run lock
  let lastDailyRunSeed: string | null = null;
  if (opts.dailyRun === 'a') {
    lastDailyRunSeed = saveA.lastDailyRunSeed;
  } else if (opts.dailyRun === 'b') {
    lastDailyRunSeed = saveB.lastDailyRunSeed;
  } else if (opts.dailyRun === 'newer_or_a') {
    const na = Number(saveA.lastDailyRunSeed ?? '0');
    const nb = Number(saveB.lastDailyRunSeed ?? '0');
    if (Number.isFinite(na) && Number.isFinite(nb) && nb > na) {
      lastDailyRunSeed = saveB.lastDailyRunSeed;
    } else {
      lastDailyRunSeed = saveA.lastDailyRunSeed ?? saveB.lastDailyRunSeed;
    }
  }

  // 6. Active run + passthrough rawFiles (including world/ terrain chunks!)
  const activeSource = opts.activeRun === 'b' ? saveB : saveA;
  const rawFiles = new Map<string, Uint8Array>();

  // Copy non-world passthrough markers from saveA first, then saveB
  for (const src of [saveA, saveB]) {
    for (const [rel, bytes] of src.rawFiles.entries()) {
      if (!rel.toLowerCase().startsWith('world/')) {
        rawFiles.set(rel, bytes);
      }
    }
  }
  // Copy world/ chunks ONLY from the chosen activeRun source (never mix terrain chunks across runs!)
  if (opts.activeRun !== 'none') {
    for (const [rel, bytes] of activeSource.rawFiles.entries()) {
      if (rel.toLowerCase().startsWith('world/')) {
        rawFiles.set(rel, bytes);
      }
    }
  } else {
    notes.push('Active run omitted — merged save starts a fresh run while keeping all merged progress.');
  }

  const activeRun =
    opts.activeRun === 'none'
      ? {
          player: null,
          worldState: null,
          sessionNumbers: activeSource.activeRun.sessionNumbers
            ? {
                attrs: { ...activeSource.activeRun.sessionNumbers.attrs },
                rawXml: activeSource.activeRun.sessionNumbers.rawXml,
              }
            : null,
          magicNumbers: null,
          worldFilesCount: 0,
          worldBytes: 0,
          clearWorldOnExport: true,
        }
      : {
          player: activeSource.activeRun.player
            ? {
                ...activeSource.activeRun.player,
                damageMultipliers: { ...activeSource.activeRun.player.damageMultipliers },
                wands: activeSource.activeRun.player.wands.map((w) => ({
                  ...w,
                  spells: w.spells.map((s) => ({ ...s })),
                })),
                inventorySpells: activeSource.activeRun.player.inventorySpells.map((s) => ({ ...s })),
                flasks: activeSource.activeRun.player.flasks.map((f) => ({
                  ...f,
                  materials: { ...f.materials },
                })),
              }
            : null,
          worldState: activeSource.activeRun.worldState
            ? {
                ...activeSource.activeRun.worldState,
                orbsFoundThisRun: [...activeSource.activeRun.worldState.orbsFoundThisRun],
                flags: [...activeSource.activeRun.worldState.flags],
                luaGlobals: { ...activeSource.activeRun.worldState.luaGlobals },
                changedMaterials: activeSource.activeRun.worldState.changedMaterials.map((m) => ({
                  ...m,
                })),
              }
            : null,
          sessionNumbers: activeSource.activeRun.sessionNumbers
            ? {
                attrs: { ...activeSource.activeRun.sessionNumbers.attrs },
                rawXml: activeSource.activeRun.sessionNumbers.rawXml,
              }
            : null,
          magicNumbers: activeSource.activeRun.magicNumbers
            ? {
                attrs: { ...activeSource.activeRun.magicNumbers.attrs },
                rawXml: activeSource.activeRun.magicNumbers.rawXml,
              }
            : null,
          worldFilesCount: activeSource.activeRun.worldFilesCount,
          worldBytes: activeSource.activeRun.worldBytes,
          clearWorldOnExport: false,
        };

  if (opts.activeRun === 'a' && !saveA.activeRun.player && saveB.activeRun.player) {
    notes.push('Save A has no active run in progress, while Save B does. Consider switching Active Run source to Save B if you want to continue that run.');
  } else if (opts.activeRun === 'b' && !saveB.activeRun.player && saveA.activeRun.player) {
    notes.push('Save B has no active run in progress, while Save A does. Consider switching Active Run source to Save A if you want to continue that run.');
  }

  // 7. Mods
  const modConfig = mergeModConfig(saveA.modConfig, saveB.modConfig, opts.modConfig);
  const modSettings = mergeModSettings(saveA.modSettings, saveB.modSettings, opts.modSettings);
  const sharedConfigXml =
    opts.sharedConfig === 'b'
      ? (saveB.sharedConfigXml ?? saveA.sharedConfigXml)
      : (saveA.sharedConfigXml ?? saveB.sharedConfigXml);

  const merged: NoitaSave = {
    label: `Merged (${saveA.label} + ${saveB.label})`,
    rootPrefix: 'save00/',
    loadedAt: new Date().toISOString(),
    persistent: {
      flags: mergedFlags,
      orbs: mergedOrbs,
      bones,
    },
    gameStats,
    streaks,
    enemyStats,
    sessions,
    lastDailyRunSeed,
    activeRun,
    modConfig,
    modSettings,
    sharedConfigXml,
    rawFiles,
    warnings: [],
  };

  return {
    merged,
    summary: {
      flagsAddedFromA,
      flagsAddedFromB,
      flagsTotal: mergedFlags.length,
      orbsAddedFromA,
      orbsAddedFromB,
      orbsTotal: mergedOrbs.length,
      bonesTotal: bones.length,
      bonesDuplicatesSkipped: duplicatesSkipped,
      enemiesTotal: Object.keys(enemyStats).length,
      sessionsTotal: sessions.length,
      keyValueKeysTotal: gameStats ? Object.keys(gameStats.keyValueStats).length : 0,
      modConfigTotal: modConfig.length,
      modSettingsTotal: modSettings?.entries.length ?? 0,
      activeRunSource: opts.activeRun,
      notes,
    },
  };
}
