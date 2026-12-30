import type {
  EnemyStatsData,
  GameStatsData,
  RunStatsBlock,
  SessionRecord,
  StreaksData,
} from '../types';
import { findChild, findChildren, parseXml, serializeXml, type XmlNode } from '../xml';

const STRING_STAT_FIELDS = new Set(['killed_by', 'killed_by_extra', 'playtime_str']);

export function formatPlaytime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function createEmptyRunStatsBlock(): RunStatsBlock {
  return {
    biomes_visited_with_wands: 0,
    damage_taken: 0,
    dead: 0,
    death_count: 0,
    'death_pos.x': 0,
    'death_pos.y': 0,
    enemies_killed: 0,
    gold: 0,
    gold_all: 0,
    gold_infinite: 0,
    healed: 0,
    heart_containers: 0,
    hp: 0,
    items: 0,
    kicks: 0,
    killed_by: '',
    killed_by_extra: '',
    places_visited: 0,
    playtime: 0,
    playtime_str: '0:00:00',
    projectiles_shot: 0,
    streaks: 0,
    teleports: 0,
    wands_edited: 0,
    world_seed: 0,
  };
}

export function parseRunStatsBlock(node: XmlNode): RunStatsBlock {
  const out = createEmptyRunStatsBlock();
  for (const [k, v] of Object.entries(node.attrs)) {
    if (STRING_STAT_FIELDS.has(k)) {
      out[k] = v;
    } else {
      const n = Number(v);
      out[k] = Number.isFinite(n) ? n : v;
    }
  }
  return out;
}

export function serializeRunStatsBlock(tag: string, block: RunStatsBlock): XmlNode {
  const attrs: Record<string, string> = {};
  const keys = Object.keys(block).sort();
  for (const k of keys) {
    if (k === 'playtime_str') {
      const pt = typeof block.playtime === 'number' ? block.playtime : 0;
      attrs[k] = block.playtime_str || formatPlaytime(pt);
    } else {
      attrs[k] = String(block[k] ?? '');
    }
  }
  return { tag, attrs, children: [], text: '' };
}

function parseKvNode(node: XmlNode | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  if (!node) return out;
  for (const e of findChildren(node, 'E')) {
    const key = e.attrs.key ?? '';
    const val = Number(e.attrs.value ?? '0');
    out[key] = Number.isFinite(val) ? val : 0;
  }
  return out;
}

function serializeKvNode(tag: string, map: Record<string, number>): XmlNode {
  const keys = Object.keys(map).sort();
  return {
    tag,
    attrs: {},
    text: '',
    children: keys.map((k) => ({
      tag: 'E',
      attrs: { key: k, value: String(map[k]) },
      children: [],
      text: '',
    })),
  };
}

export function parseGameStatsXml(xml: string): GameStatsData {
  const root = parseXml(xml);
  const kvNode = findChild(root, 'KEY_VALUE_STATS');
  const sessionNode = findChild(root, 'session');
  const highestNode = findChild(root, 'highest');
  const globalNode = findChild(root, 'global');
  const prevBestNode = findChild(root, 'prev_best');

  return {
    attrs: { ...root.attrs },
    keyValueStats: parseKvNode(kvNode),
    session: sessionNode ? parseRunStatsBlock(sessionNode) : null,
    highest: highestNode ? parseRunStatsBlock(highestNode) : null,
    global: globalNode ? parseRunStatsBlock(globalNode) : null,
    prevBest: prevBestNode ? parseRunStatsBlock(prevBestNode) : null,
    rawXml: xml,
  };
}

export function serializeGameStatsXml(data: GameStatsData): string {
  const children: XmlNode[] = [];
  children.push(serializeKvNode('KEY_VALUE_STATS', data.keyValueStats));
  if (data.session) children.push(serializeRunStatsBlock('session', data.session));
  if (data.highest) children.push(serializeRunStatsBlock('highest', data.highest));
  if (data.global) children.push(serializeRunStatsBlock('global', data.global));
  if (data.prevBest) children.push(serializeRunStatsBlock('prev_best', data.prevBest));

  const root: XmlNode = {
    tag: 'GameStats',
    attrs: {
      DEBUG_FIXED_STATS: data.attrs.DEBUG_FIXED_STATS ?? '0',
      DEBUG_HOW_MANY_RESETS: data.attrs.DEBUG_HOW_MANY_RESETS ?? '0',
      STATS_VERSION: data.attrs.STATS_VERSION ?? '4',
      session_dead: data.attrs.session_dead ?? '0',
      ...data.attrs,
    },
    children,
    text: '',
  };
  return serializeXml(root);
}

export function parseStreaksXml(xml: string): StreaksData {
  const root = parseXml(xml);
  return { attrs: { ...root.attrs }, rawXml: xml };
}

export function serializeStreaksXml(data: StreaksData): string {
  return serializeXml({ tag: 'GameStreaks', attrs: data.attrs, children: [], text: '' });
}

export function parseEnemyStatsXml(enemyId: string, xml: string): EnemyStatsData {
  const root = parseXml(xml);
  return {
    enemyId,
    deaths: Number(root.attrs.deaths ?? '0') || 0,
    kills: Number(root.attrs.kills ?? '0') || 0,
    playerKills: Number(root.attrs.player_kills ?? '0') || 0,
    playerProjectileCount: Number(root.attrs.player_projectile_count ?? '0') || 0,
    deathMap: parseKvNode(findChild(root, 'death_map')),
    killMap: parseKvNode(findChild(root, 'kill_map')),
  };
}

export function serializeEnemyStatsXml(data: EnemyStatsData): string {
  const root: XmlNode = {
    tag: 'Stats',
    attrs: {
      deaths: String(data.deaths),
      kills: String(data.kills),
      player_kills: String(data.playerKills),
      player_projectile_count: String(data.playerProjectileCount),
    },
    text: '',
    children: [
      serializeKvNode('death_map', data.deathMap),
      serializeKvNode('kill_map', data.killMap),
    ],
  };
  return serializeXml(root);
}

export function parseSessionStatsXml(
  id: string,
  filename: string,
  xml: string,
): Partial<SessionRecord> {
  const root = parseXml(xml);
  const statsNode = findChild(root, 'stats');
  const baselineNode = findChild(root, 'biome_baseline');
  return {
    id,
    statsFilename: filename,
    buildName: root.attrs.BUILD_NAME ?? '',
    stats: statsNode ? parseRunStatsBlock(statsNode) : undefined,
    biomeBaseline: baselineNode ? parseRunStatsBlock(baselineNode) : undefined,
    rawStatsXml: xml,
  };
}

export function parseSessionKillsXml(
  id: string,
  filename: string,
  xml: string,
): Partial<SessionRecord> {
  const root = parseXml(xml);
  return {
    id,
    killsFilename: filename,
    kills: {
      deaths: Number(root.attrs.deaths ?? '0') || 0,
      kills: Number(root.attrs.kills ?? '0') || 0,
      playerKills: Number(root.attrs.player_kills ?? '0') || 0,
      playerProjectileCount: Number(root.attrs.player_projectile_count ?? '0') || 0,
      deathMap: parseKvNode(findChild(root, 'death_map')),
      killMap: parseKvNode(findChild(root, 'kill_map')),
    },
    rawKillsXml: xml,
  };
}

export function parseLastDailyRunXml(xml: string): string | null {
  const root = parseXml(xml);
  return root.attrs.seed ?? null;
}

export function serializeLastDailyRunXml(seed: string): string {
  return serializeXml({
    tag: 'LastDailyRunPlayed',
    attrs: { seed },
    children: [],
    text: '',
  });
}
