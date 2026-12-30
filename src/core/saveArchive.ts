import { unzipSync, zipSync } from 'fflate';
import { parseModSettingsBin, serializeModSettingsBin } from './modSettings';
import {
  parsePlayerXml,
  parseSessionNumbersXml,
  parseWorldStateXml,
  serializePlayerXml,
  serializeSessionNumbersXml,
  serializeWorldStateXml,
} from './parsers/activeRun';
import { parseModConfigXml, serializeModConfigXml } from './parsers/mods';
import { parseWandXml, serializeWandXml } from './parsers/persistent';
import {
  createEmptyRunStatsBlock,
  parseEnemyStatsXml,
  parseGameStatsXml,
  parseLastDailyRunXml,
  parseSessionKillsXml,
  parseSessionStatsXml,
  parseStreaksXml,
  serializeEnemyStatsXml,
  serializeGameStatsXml,
  serializeLastDailyRunXml,
  serializeStreaksXml,
} from './parsers/stats';
import { decryptSalakieliText, encryptSalakieliText } from './salakieli';
import type { EnemyStatsData, NoitaSave, SessionRecord, WandData } from './types';

const decoder = new TextDecoder('utf-8');
const encoder = new TextEncoder();

const IGNORED_MARKER_FILES = new Set([
  'steam_autocloud.vdf',
  'DONT PLACE ANY FILES HERE - THIS FOLDER MIGHT BE CLEARED BY THE GAME',
]);

function normalizePath(p: string): string {
  return p.replace(/\\/g, '/').replace(/^\/+/, '');
}

/**
 * Given a map of arbitrary file paths (e.g. from a folder picker or ZIP),
 * detects the `save00/` root prefix so users can drop `save00/`, `Nolla_Games_Noita/`,
 * or a ZIP containing `save00/` directly.
 */
export function normalizeSaveFileMap(input: Map<string, Uint8Array>): {
  files: Map<string, Uint8Array>;
  sharedConfig: Uint8Array | null;
  rootPrefix: string;
} {
  const norm = new Map<string, Uint8Array>();
  for (const [k, v] of input.entries()) {
    const clean = normalizePath(k);
    if (!clean || clean.endsWith('/')) continue;
    norm.set(clean, v);
  }

  let sharedConfig: Uint8Array | null = null;
  for (const [k, v] of norm.entries()) {
    if (k.toLowerCase().endsWith('save_shared/config.xml')) {
      sharedConfig = v;
    }
  }

  // Detect save00/ prefix if present
  let prefix = '';
  for (const k of norm.keys()) {
    const m = k.match(/^(.*?save0[0-6]\/)/i);
    if (m) {
      // Prefer save00 if available
      if (m[1].toLowerCase().endsWith('save00/')) {
        prefix = m[1];
        break;
      }
      if (!prefix) prefix = m[1];
    }
  }

  if (!prefix) {
    // Check if files are nested under a single wrapper folder like "backup-2026/persistent/..."
    const markers = ['persistent/', 'stats/', 'player.xml', 'world_state.xml', 'mod_config.xml'];
    for (const k of norm.keys()) {
      for (const mk of markers) {
        const idx = k.toLowerCase().indexOf(mk);
        if (idx > 0 && k[idx - 1] === '/') {
          prefix = k.slice(0, idx);
          break;
        }
      }
      if (prefix) break;
    }
  }

  const files = new Map<string, Uint8Array>();
  for (const [k, v] of norm.entries()) {
    if (prefix) {
      if (k.startsWith(prefix)) {
        const rel = k.slice(prefix.length);
        if (rel) files.set(rel, v);
      }
    } else {
      if (!k.toLowerCase().startsWith('save_shared/')) {
        files.set(k, v);
      }
    }
  }

  return { files, sharedConfig, rootPrefix: prefix || 'save00/' };
}

export async function parseNoitaSaveFromFiles(
  inputFiles: Map<string, Uint8Array>,
  label = 'save00',
): Promise<NoitaSave> {
  const { files, sharedConfig, rootPrefix } = normalizeSaveFileMap(inputFiles);
  const warnings: string[] = [];

  const flagsSet = new Set<string>();
  const orbsSet = new Set<string>();
  const bones: WandData[] = [];
  const enemyStats: Record<string, EnemyStatsData> = {};
  const sessionsMap = new Map<string, SessionRecord>();

  let gameStats = null;
  let streaks = null;
  let lastDailyRunSeed: string | null = null;
  let player = null;
  let worldState = null;
  let sessionNumbers = null;
  let magicNumbers = null;
  let modConfig = [] as NoitaSave['modConfig'];
  let modSettings = null;
  let worldFilesCount = 0;
  let worldBytes = 0;

  for (const [rel, bytes] of files.entries()) {
    const lower = rel.toLowerCase();

    if (lower.startsWith('world/')) {
      if (!IGNORED_MARKER_FILES.has(rel.split('/').pop() ?? '')) {
        worldFilesCount++;
        worldBytes += bytes.byteLength;
      }
      continue;
    }

    // Persistent flags
    if (lower.startsWith('persistent/flags/')) {
      const name = rel.slice('persistent/flags/'.length);
      if (name && !name.includes('/') && !IGNORED_MARKER_FILES.has(name)) {
        flagsSet.add(name);
      }
      continue;
    }

    // Persistent orbs
    if (lower.startsWith('persistent/orbs_new/')) {
      const name = rel.slice('persistent/orbs_new/'.length);
      if (name && !name.includes('/') && !IGNORED_MARKER_FILES.has(name)) {
        orbsSet.add(name);
      }
      continue;
    }

    // Persistent bones (ghost wands)
    if (lower.startsWith('persistent/bones_new/') && lower.endsWith('.xml')) {
      const filename = rel.slice('persistent/bones_new/'.length);
      try {
        const xml = decoder.decode(bytes);
        bones.push(parseWandXml(xml, filename.replace(/\.xml$/i, ''), filename));
      } catch (err) {
        warnings.push(`Failed to parse bones wand ${filename}: ${(err as Error).message}`);
      }
      continue;
    }

    // Encrypted stats/_stats.salakieli
    if (lower === 'stats/_stats.salakieli') {
      try {
        const xml = await decryptSalakieliText(bytes, 'stats');
        gameStats = parseGameStatsXml(xml);
      } catch (err) {
        warnings.push(`Failed to decrypt stats/_stats.salakieli: ${(err as Error).message}`);
      }
      continue;
    }

    // Encrypted stats/_streaks.salakieli
    if (lower === 'stats/_streaks.salakieli') {
      try {
        const xml = await decryptSalakieliText(bytes, 'stats');
        streaks = parseStreaksXml(xml);
      } catch (err) {
        warnings.push(`Failed to decrypt stats/_streaks.salakieli: ${(err as Error).message}`);
      }
      continue;
    }

    // Per-enemy stats XML
    if (lower.startsWith('stats/stats_') && lower.endsWith('.xml') && !lower.includes('/sessions/')) {
      const fn = rel.slice('stats/'.length);
      const enemyId = fn.slice('stats_'.length, -'.xml'.length);
      try {
        enemyStats[enemyId] = parseEnemyStatsXml(enemyId, decoder.decode(bytes));
      } catch (err) {
        warnings.push(`Failed to parse ${rel}: ${(err as Error).message}`);
      }
      continue;
    }

    // Session history
    if (lower.startsWith('stats/sessions/') && lower.endsWith('.xml')) {
      const fn = rel.slice('stats/sessions/'.length);
      const mStats = fn.match(/^(.+)_stats\.xml$/i);
      const mKills = fn.match(/^(.+)_kills\.xml$/i);
      try {
        if (mStats) {
          const id = mStats[1];
          const prev = sessionsMap.get(id) ?? { id };
          sessionsMap.set(id, { ...prev, ...parseSessionStatsXml(id, fn, decoder.decode(bytes)) });
        } else if (mKills) {
          const id = mKills[1];
          const prev = sessionsMap.get(id) ?? { id };
          sessionsMap.set(id, { ...prev, ...parseSessionKillsXml(id, fn, decoder.decode(bytes)) });
        }
      } catch (err) {
        warnings.push(`Failed to parse session file ${fn}: ${(err as Error).message}`);
      }
      continue;
    }

    if (lower === 'stats/_last_daily_run_played.xml') {
      try {
        lastDailyRunSeed = parseLastDailyRunXml(decoder.decode(bytes));
      } catch (err) {
        warnings.push(`Failed to parse _last_daily_run_played.xml: ${(err as Error).message}`);
      }
      continue;
    }

    // Active run player
    if (lower === 'player.xml') {
      try {
        player = parsePlayerXml(decoder.decode(bytes), 'player.xml');
      } catch (err) {
        warnings.push(`Failed to parse player.xml: ${(err as Error).message}`);
      }
      continue;
    }
    if (lower === 'player.salakieli' && !player) {
      try {
        const xml = await decryptSalakieliText(bytes, 'player');
        player = parsePlayerXml(xml, 'player.salakieli');
      } catch (err) {
        warnings.push(`Failed to decrypt player.salakieli: ${(err as Error).message}`);
      }
      continue;
    }

    // Active run world_state
    if (lower === 'world_state.xml') {
      try {
        worldState = parseWorldStateXml(decoder.decode(bytes), 'world_state.xml');
      } catch (err) {
        warnings.push(`Failed to parse world_state.xml: ${(err as Error).message}`);
      }
      continue;
    }
    if (lower === 'world_state.salakieli' && !worldState) {
      try {
        const xml = await decryptSalakieliText(bytes, 'world_state');
        worldState = parseWorldStateXml(xml, 'world_state.salakieli');
      } catch (err) {
        warnings.push(`Failed to decrypt world_state.salakieli: ${(err as Error).message}`);
      }
      continue;
    }

    if (lower === 'session_numbers.salakieli') {
      try {
        const xml = await decryptSalakieliText(bytes, 'session_numbers');
        sessionNumbers = parseSessionNumbersXml(xml);
      } catch (err) {
        warnings.push(`Failed to decrypt session_numbers.salakieli: ${(err as Error).message}`);
      }
      continue;
    }

    if (lower === 'magic_numbers.salakieli') {
      try {
        const xml = await decryptSalakieliText(bytes, 'session_numbers');
        magicNumbers = parseSessionNumbersXml(xml);
      } catch (err) {
        warnings.push(`Failed to decrypt magic_numbers.salakieli: ${(err as Error).message}`);
      }
      continue;
    }

    if (lower === 'mod_config.xml') {
      try {
        modConfig = parseModConfigXml(decoder.decode(bytes));
      } catch (err) {
        warnings.push(`Failed to parse mod_config.xml: ${(err as Error).message}`);
      }
      continue;
    }

    if (lower === 'mod_settings.bin') {
      try {
        modSettings = parseModSettingsBin(bytes);
      } catch (err) {
        warnings.push(`Failed to parse mod_settings.bin: ${(err as Error).message}`);
      }
      continue;
    }
  }

  bones.sort((a, b) => (a.filename ?? a.id).localeCompare(b.filename ?? b.id));
  const sessions = Array.from(sessionsMap.values()).sort((a, b) => b.id.localeCompare(a.id));

  return {
    label,
    rootPrefix,
    loadedAt: new Date().toISOString(),
    persistent: {
      flags: Array.from(flagsSet).sort(),
      orbs: Array.from(orbsSet).sort((a, b) => {
        const na = Number(a);
        const nb = Number(b);
        if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
        return a.localeCompare(b);
      }),
      bones,
    },
    gameStats,
    streaks,
    enemyStats,
    sessions,
    lastDailyRunSeed,
    activeRun: {
      player,
      worldState,
      sessionNumbers,
      magicNumbers,
      worldFilesCount,
      worldBytes,
      clearWorldOnExport: false,
    },
    modConfig,
    modSettings,
    sharedConfigXml: sharedConfig ? decoder.decode(sharedConfig) : null,
    rawFiles: files,
    warnings,
  };
}

export async function parseNoitaSaveFromZip(
  zipBytes: Uint8Array,
  label = 'save00.zip',
): Promise<NoitaSave> {
  const unzipped = unzipSync(zipBytes);
  const map = new Map<string, Uint8Array>();
  for (const [k, v] of Object.entries(unzipped)) {
    map.set(k, v);
  }
  return parseNoitaSaveFromFiles(map, label);
}

export async function parseNoitaSaveFromFileList(
  fileList: FileList | File[],
  label = 'save00',
): Promise<NoitaSave> {
  const arr = Array.from(fileList);
  if (arr.length === 1 && arr[0].name.toLowerCase().endsWith('.zip')) {
    const buf = new Uint8Array(await arr[0].arrayBuffer());
    return parseNoitaSaveFromZip(buf, arr[0].name);
  }
  const map = new Map<string, Uint8Array>();
  for (const f of arr) {
    const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
    map.set(rel, new Uint8Array(await f.arrayBuffer()));
  }
  return parseNoitaSaveFromFiles(map, label);
}

/**
 * Serializes a `NoitaSave` back into a complete relative-path file map ready for ZIP or Folder export.
 * Preserves all untouched binary/world/marker files from `save.rawFiles` unless explicitly replaced/cleared.
 */
export async function exportNoitaSaveToFiles(save: NoitaSave): Promise<Map<string, Uint8Array>> {
  const out = new Map<string, Uint8Array>();

  // 1. Copy passthrough files (excluding domains we serialize fresh)
  for (const [rel, bytes] of save.rawFiles.entries()) {
    const lower = rel.toLowerCase();
    const baseName = rel.split('/').pop() ?? '';

    if (lower.startsWith('world/')) {
      if (save.activeRun.clearWorldOnExport && !IGNORED_MARKER_FILES.has(baseName)) {
        continue;
      }
      out.set(rel, bytes);
      continue;
    }

    if (lower.startsWith('persistent/flags/') && !IGNORED_MARKER_FILES.has(baseName)) continue;
    if (lower.startsWith('persistent/orbs_new/') && !IGNORED_MARKER_FILES.has(baseName)) continue;
    if (lower.startsWith('persistent/bones_new/') && lower.endsWith('.xml')) continue;
    if (lower === 'stats/_stats.salakieli') continue;
    if (lower === 'stats/_streaks.salakieli') continue;
    if (lower.startsWith('stats/stats_') && lower.endsWith('.xml') && !lower.includes('/sessions/'))
      continue;
    if (lower.startsWith('stats/sessions/') && lower.endsWith('.xml')) continue;
    if (lower === 'stats/_last_daily_run_played.xml') continue;
    if (lower === 'player.xml' || lower === 'player.salakieli') continue;
    if (lower === 'world_state.xml' || lower === 'world_state.salakieli') continue;
    if (lower === 'session_numbers.salakieli' || lower === 'magic_numbers.salakieli') continue;
    if (lower === 'mod_config.xml' || lower === 'mod_settings.bin') continue;

    out.set(rel, bytes);
  }

  // 2. Persistent flags
  for (const flag of save.persistent.flags) {
    if (!flag || flag.includes('/') || flag.includes('..')) continue;
    out.set(`persistent/flags/${flag}`, new Uint8Array(0));
  }

  // 3. Persistent orbs
  for (const orb of save.persistent.orbs) {
    if (!orb || orb.includes('/') || orb.includes('..')) continue;
    out.set(`persistent/orbs_new/${orb}`, new Uint8Array(0));
  }

  // 4. Persistent bones
  const usedBoneNames = new Set<string>();
  for (let i = 0; i < save.persistent.bones.length; i++) {
    const wand = save.persistent.bones[i];
    let fn = wand.filename || `item${10000 + i}.xml`;
    if (!fn.toLowerCase().endsWith('.xml')) fn += '.xml';
    while (usedBoneNames.has(fn)) {
      fn = `item${10000 + Math.floor(Math.random() * 89999)}.xml`;
    }
    usedBoneNames.add(fn);
    out.set(`persistent/bones_new/${fn}`, encoder.encode(serializeWandXml(wand)));
  }

  // 5. Stats
  if (save.gameStats) {
    const xml = serializeGameStatsXml(save.gameStats);
    out.set('stats/_stats.salakieli', await encryptSalakieliText(xml, 'stats'));
  }
  if (save.streaks) {
    const xml = serializeStreaksXml(save.streaks);
    out.set('stats/_streaks.salakieli', await encryptSalakieliText(xml, 'stats'));
  }
  for (const [enemyId, est] of Object.entries(save.enemyStats)) {
    if (!enemyId || enemyId.includes('/')) continue;
    out.set(`stats/stats_${enemyId}.xml`, encoder.encode(serializeEnemyStatsXml(est)));
  }
  for (const sess of save.sessions) {
    if (sess.rawStatsXml) {
      out.set(
        `stats/sessions/${sess.statsFilename ?? `${sess.id}_stats.xml`}`,
        encoder.encode(sess.rawStatsXml),
      );
    }
    if (sess.rawKillsXml) {
      out.set(
        `stats/sessions/${sess.killsFilename ?? `${sess.id}_kills.xml`}`,
        encoder.encode(sess.rawKillsXml),
      );
    }
  }
  if (save.lastDailyRunSeed !== null && save.lastDailyRunSeed !== '') {
    out.set(
      'stats/_last_daily_run_played.xml',
      encoder.encode(serializeLastDailyRunXml(save.lastDailyRunSeed)),
    );
  }

  // 6. Active run files
  if (save.activeRun.player) {
    const xml = serializePlayerXml(save.activeRun.player);
    if (save.activeRun.player.sourcePath === 'player.salakieli') {
      out.set('player.salakieli', await encryptSalakieliText(xml, 'player'));
    } else {
      out.set('player.xml', encoder.encode(xml));
    }
  }
  if (save.activeRun.worldState) {
    const xml = serializeWorldStateXml(save.activeRun.worldState);
    if (save.activeRun.worldState.sourcePath === 'world_state.salakieli') {
      out.set('world_state.salakieli', await encryptSalakieliText(xml, 'world_state'));
    } else {
      out.set('world_state.xml', encoder.encode(xml));
    }
  }
  if (save.activeRun.sessionNumbers) {
    const xml = serializeSessionNumbersXml('SessionNumbers', save.activeRun.sessionNumbers);
    out.set('session_numbers.salakieli', await encryptSalakieliText(xml, 'session_numbers'));
  }
  if (save.activeRun.magicNumbers) {
    const xml = serializeSessionNumbersXml('MagicNumbers', save.activeRun.magicNumbers);
    out.set('magic_numbers.salakieli', await encryptSalakieliText(xml, 'session_numbers'));
  }

  // 7. Mods
  if (save.modConfig.length > 0) {
    out.set('mod_config.xml', encoder.encode(serializeModConfigXml(save.modConfig)));
  }
  if (save.modSettings) {
    out.set('mod_settings.bin', serializeModSettingsBin(save.modSettings));
  }

  return out;
}

export async function exportNoitaSaveToZip(
  save: NoitaSave,
  includeSave00Folder = true,
): Promise<Uint8Array> {
  const files = await exportNoitaSaveToFiles(save);
  const zipObj: Record<string, Uint8Array> = {};
  const prefix = includeSave00Folder ? 'save00/' : '';
  for (const [rel, bytes] of files.entries()) {
    zipObj[`${prefix}${rel}`] = bytes;
  }
  if (save.sharedConfigXml) {
    zipObj['save_shared/config.xml'] = encoder.encode(save.sharedConfigXml);
  }
  return zipSync(zipObj, { level: 6 });
}

/**
 * Generates a completely synthetic, spoiler-free demo save so users can test the editor & merger immediately.
 */
export function createDemoSave(variant: 'pc1' | 'pc2' = 'pc1'): NoitaSave {
  const isPc1 = variant === 'pc1';
  const globalStats = createEmptyRunStatsBlock();
  globalStats.death_count = isPc1 ? 24 : 18;
  globalStats.enemies_killed = isPc1 ? 412 : 295;
  globalStats.gold = isPc1 ? 24500 : 19200;
  globalStats.playtime = isPc1 ? 28400 : 19100;
  globalStats.playtime_str = isPc1 ? '7:53:20' : '5:18:20';
  globalStats.places_visited = isPc1 ? 48 : 37;
  globalStats.items = isPc1 ? 120 : 88;
  globalStats.hp = isPc1 ? 3200 : 2100;

  const highestStats = createEmptyRunStatsBlock();
  highestStats.enemies_killed = isPc1 ? 84 : 112;
  highestStats.gold = isPc1 ? 3200 : 5400;
  highestStats.hp = isPc1 ? 225 : 300;
  highestStats.places_visited = isPc1 ? 6 : 7;
  highestStats.items = isPc1 ? 18 : 24;

  const playerXml = `<Entity _version="1" name="player" serialize="1" tags="player_unit">
  <_Transform position.x="${isPc1 ? 227 : -140}" position.y="${isPc1 ? -85 : 1380}" rotation="0" scale.x="1" scale.y="1"></_Transform>
  <DamageModelComponent hp="${isPc1 ? 4 : 6.4}" max_hp="${isPc1 ? 5 : 8}" air_in_lungs="7" air_in_lungs_max="7">
    <damage_multipliers fire="1" toxic="1" explosion="1" projectile="1" melee="1" electricity="1" slice="1" ice="1" drill="1" curse="1"></damage_multipliers>
  </DamageModelComponent>
  <WalletComponent money="${isPc1 ? 750 : 2450}" money_spent="1200" mHasReachedInf="0"></WalletComponent>
  <Entity name="inventory_quick" serialize="1">
    <Entity _version="1" name="" serialize="1" tags="hittable,teleportable_NOT,wand">
      <_Transform position.x="0" position.y="0" rotation="0" scale.x="1" scale.y="1"></_Transform>
      <AbilityComponent _enabled="0" mana="260" mana_max="260" mana_charge_speed="75" reload_time_frames="18" sprite_file="data/items_gfx/wands/wand_0001.png" ui_name="${isPc1 ? 'Starter Bolt Wand' : 'Rapid Spark Wand'}" use_gun_script="1">
        <gun_config actions_per_round="1" deck_capacity="5" reload_time="18" shuffle_deck_when_empty="0"></gun_config>
        <gunaction_config fire_rate_wait="5" speed_multiplier="1" spread_degrees="1"></gunaction_config>
      </AbilityComponent>
      <ItemComponent _enabled="0" inventory_slot.x="0" inventory_slot.y="0" is_identified="1" is_pickable="1"></ItemComponent>
      <Entity _version="1" name="" serialize="1" tags="card_action">
        <ItemActionComponent action_id="LIGHT_BULLET"></ItemActionComponent>
        <ItemComponent inventory_slot.x="0" inventory_slot.y="0" permanently_attached="0" uses_remaining="-1"></ItemComponent>
      </Entity>
      <Entity _version="1" name="" serialize="1" tags="card_action">
        <ItemActionComponent action_id="${isPc1 ? 'BOMB' : 'CHAINSAW'}"></ItemActionComponent>
        <ItemComponent inventory_slot.x="1" inventory_slot.y="0" permanently_attached="0" uses_remaining="${isPc1 ? 3 : -1}"></ItemComponent>
      </Entity>
    </Entity>
    <Entity _version="1" name="potion" serialize="1" tags="item_pickup,potion">
      <ItemComponent inventory_slot.x="4" inventory_slot.y="0" item_name="Water Flask"></ItemComponent>
      <MaterialSuckerComponent barrel_size="1000"></MaterialSuckerComponent>
      <MaterialInventoryComponent>
        <count_per_material_type>
          <Material count="1000" material="${isPc1 ? 'water' : 'ambrosia'}"></Material>
        </count_per_material_type>
      </MaterialInventoryComponent>
    </Entity>
  </Entity>
  <Entity name="inventory_full" serialize="1">
    <Entity _version="1" name="" serialize="1" tags="card_action">
      <ItemActionComponent action_id="DIGGER"></ItemActionComponent>
      <ItemComponent inventory_slot.x="0" inventory_slot.y="0" permanently_attached="0" uses_remaining="-1"></ItemComponent>
    </Entity>
  </Entity>
</Entity>`;

  const worldStateXml = `<Entity _version="1" name="world_state" serialize="1">
  <WorldStateComponent time="0.25" time_total="1240" day_count="1" rain="0" fog="0">
    <orbs_found_thisrun><primitive>0</primitive></orbs_found_thisrun>
    <flags><string>player_status_drunk</string></flags>
    <lua_globals>
      <E key="PERK_PICKED_TINKER_WITH_WANDS_EVERYWHERE_PICKUP_COUNT" value="1"></E>
      <E key="TEMPLE_PEACE_WITH_GODS" value="0"></E>
    </lua_globals>
    <changed_materials></changed_materials>
  </WorldStateComponent>
</Entity>`;

  return {
    label: isPc1 ? 'Demo Save (Desktop PC)' : 'Demo Save (Laptop PC)',
    rootPrefix: 'save00/',
    loadedAt: new Date().toISOString(),
    persistent: {
      flags: (isPc1
        ? [
            'action_light_bullet',
            'action_bomb',
            'action_digger',
            'action_chainsaw',
            'perk_picked_edit_wands_everywhere',
            'perk_picked_protection_fire',
            'intro_seen',
          ]
        : [
            'action_light_bullet',
            'action_black_hole',
            'action_teleport_projectile',
            'action_chainsaw',
            'perk_picked_protection_explosion',
            'perk_picked_vampirism',
            'intro_seen',
          ]
      ).sort(),
      orbs: isPc1 ? ['0', '1', '2'] : ['0', '2', '3', '5'],
      bones: [],
    },
    gameStats: {
      attrs: {
        DEBUG_FIXED_STATS: '0',
        DEBUG_HOW_MANY_RESETS: '0',
        STATS_VERSION: '4',
        session_dead: '0',
      },
      keyValueStats: isPc1
        ? {
            action_light_bullet: 1200,
            action_bomb: 45,
            zombie_weak: 68,
            miner_weak: 42,
          }
        : {
            action_light_bullet: 850,
            action_black_hole: 19,
            zombie_weak: 51,
            shotgunner_weak: 33,
          },
      session: null,
      highest: highestStats,
      global: globalStats,
      prevBest: { ...highestStats },
      rawXml: '',
    },
    streaks: { attrs: { current_streak_count: isPc1 ? '1' : '2', has_started_streak_attempt: '0' }, rawXml: '' },
    enemyStats: isPc1
      ? {
          zombie_weak: {
            enemyId: 'zombie_weak',
            deaths: 68,
            kills: 2,
            playerKills: 59,
            playerProjectileCount: 0,
            deathMap: { 'player | $damage_projectile': 59 },
            killMap: { player: 2 },
          },
        }
      : {
          zombie_weak: {
            enemyId: 'zombie_weak',
            deaths: 51,
            kills: 1,
            playerKills: 44,
            playerProjectileCount: 0,
            deathMap: { 'player | $damage_projectile': 44 },
            killMap: { player: 1 },
          },
          shotgunner_weak: {
            enemyId: 'shotgunner_weak',
            deaths: 33,
            kills: 4,
            playerKills: 31,
            playerProjectileCount: 0,
            deathMap: { 'player | $damage_projectile': 31 },
            killMap: { player: 4 },
          },
        },
    sessions: [],
    lastDailyRunSeed: isPc1 ? '20261230' : '20261231',
    activeRun: {
      player: parsePlayerXml(playerXml, 'player.xml'),
      worldState: parseWorldStateXml(worldStateXml, 'world_state.xml'),
      sessionNumbers: {
        attrs: {
          BIOME_MAP: 'data/biome_impl/biome_map.png',
          NEW_GAME_PLUS_COUNT: '0',
          DESIGN_NEW_GAME_PLUS_ATTACK_SPEED: '1',
          DESIGN_NEW_GAME_PLUS_HP_SCALE_MIN: '1',
          DESIGN_NEW_GAME_PLUS_HP_SCALE_MAX: '1',
        },
        rawXml: '',
      },
      magicNumbers: null,
      worldFilesCount: 0,
      worldBytes: 0,
      clearWorldOnExport: false,
    },
    modConfig: isPc1
      ? [
          { name: 'nightmare', enabled: false, settingsFoldOpen: false, workshopItemId: '0' },
          { name: 'daily_practice', enabled: false, settingsFoldOpen: false, workshopItemId: '0' },
        ]
      : [
          { name: 'nightmare', enabled: false, settingsFoldOpen: false, workshopItemId: '0' },
          { name: 'starting_loadouts', enabled: true, settingsFoldOpen: false, workshopItemId: '0' },
        ],
    modSettings: {
      version: 0,
      entries: isPc1
        ? [{ key: 'demo.setting_a', valueType: 1, value: true, nextValueType: 0, nextValue: null }]
        : [{ key: 'demo.setting_b', valueType: 2, value: 42, nextValueType: 0, nextValue: null }],
    },
    sharedConfigXml: null,
    rawFiles: new Map(),
    warnings: [],
  };
}
