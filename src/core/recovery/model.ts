/**
 * Read-only analysis and narrowly scoped, surgical byte-range edits to Noita's
 * normal Continue XML (`player.xml` and `world_state.xml`), ported directly from
 * `noita-recovery/src/model.rs`.
 *
 * Unlike full XML re-serialization, surgical range patching preserves original
 * line endings, attribute ordering, embedded data, escapes, and unrelated mods
 * byte-for-byte.
 */

import { decodeXmlEntities } from '../xml';
import { inspectTerrain, type TerrainInspection } from './terrain';

const PLAYER_FILE = 'player.xml';
const WORLD_FILE = 'world_state.xml';
const EW_ITEM_NOTIFY = 'mods/quant.ew/files/system/entity_sync_helper/item_notify.lua';
const MAX_XML_BYTES = 16 * 1024 * 1024;
const MAX_XML_NODES = 300_000;

const utf8Decoder = new TextDecoder('utf-8', { fatal: true });
const utf8Encoder = new TextEncoder();

export interface TextRange {
  start: number;
  end: number;
}

interface SpannedAttr {
  value: string;
  valueRange: TextRange;
}

interface SpannedNode {
  tag: string;
  attrs: Map<string, SpannedAttr>;
  children: SpannedNode[];
  parent: SpannedNode | null;
  range: TextRange;
}

export interface RecoveryScan {
  terrain: TerrainInspection;
  position: [number, number];
  hp: [number, number] | null;
  gold: string;
  spells: number;
  wands: number;
  temples: number;
  ew: boolean;
  movable: boolean;
  snapshot: number;
  duplicates: string[];
  notes: string[];
  /** Internal surgical edit ranges (not serialized). */
  staleRange: TextRange | null;
  duplicateRanges: TextRange[];
}

export interface RecoveryPlan {
  clear: boolean;
  dedup: boolean;
  relocate: boolean;
  spot: number;
}

export function createRecommendedRecoveryPlan(scan: RecoveryScan): RecoveryPlan {
  return {
    clear: scan.staleRange !== null,
    dedup: scan.duplicateRanges.length > 0,
    relocate: false,
    spot: 0,
  };
}

export function countRecoveryPlanEdits(plan: RecoveryPlan): number {
  return (plan.clear ? 1 : 0) + (plan.dedup ? 1 : 0) + (plan.relocate ? 1 : 0);
}

/**
 * Strict, span-preserving XML parser that rejects malformed/truncated XML
 * and records exact UTF-16 character ranges for every element and attribute value.
 */
function parseSpannedXml(source: string, filename: string): SpannedNode {
  let i = 0;
  const n = source.length;
  const root: SpannedNode = {
    tag: '__ROOT__',
    attrs: new Map(),
    children: [],
    parent: null,
    range: { start: 0, end: n },
  };
  const stack: SpannedNode[] = [root];
  let nodeCount = 0;

  const isWs = (ch: string) => ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n';
  const skipWs = () => {
    while (i < n && isWs(source[i])) i++;
  };

  while (i < n) {
    const lt = source.indexOf('<', i);
    if (lt === -1) break;
    i = lt;

    if (source.startsWith('<!--', i)) {
      const end = source.indexOf('-->', i + 4);
      if (end === -1) throw new Error(`Cannot safely edit invalid ${filename}: unclosed comment`);
      i = end + 3;
      continue;
    }
    if (source.startsWith('<?', i)) {
      const end = source.indexOf('?>', i + 2);
      if (end === -1) {
        throw new Error(`Cannot safely edit invalid ${filename}: unclosed processing instruction`);
      }
      i = end + 2;
      continue;
    }
    if (source.startsWith('<![CDATA[', i)) {
      const end = source.indexOf(']]>', i + 9);
      if (end === -1) throw new Error(`Cannot safely edit invalid ${filename}: unclosed CDATA`);
      i = end + 3;
      continue;
    }
    if (source.startsWith('</', i)) {
      const gt = source.indexOf('>', i + 2);
      if (gt === -1) {
        throw new Error(`Cannot safely edit invalid ${filename}: unclosed closing tag`);
      }
      const closeName = source.slice(i + 2, gt).trim();
      const top = stack[stack.length - 1];
      if (stack.length <= 1 || top.tag !== closeName) {
        throw new Error(
          `Cannot safely edit invalid ${filename}: mismatched closing tag </${closeName}>`,
        );
      }
      top.range.end = gt + 1;
      stack.pop();
      i = gt + 1;
      continue;
    }

    const elemStart = i;
    i++; // '<'
    const tagStart = i;
    while (i < n && !isWs(source[i]) && source[i] !== '>' && source[i] !== '/') i++;
    const tag = source.slice(tagStart, i);
    if (!tag) {
      throw new Error(`Cannot safely edit invalid ${filename}: empty tag name`);
    }

    nodeCount++;
    if (nodeCount > MAX_XML_NODES) {
      throw new Error(`Cannot safely edit invalid ${filename}: XML node limit exceeded`);
    }

    const attrs = new Map<string, SpannedAttr>();
    let selfClosing = false;
    let closedTag = false;

    while (i < n) {
      skipWs();
      if (i >= n) break;
      if (source[i] === '>') {
        i++;
        closedTag = true;
        break;
      }
      if (source[i] === '/' && source[i + 1] === '>') {
        selfClosing = true;
        closedTag = true;
        i += 2;
        break;
      }
      const attrStart = i;
      while (i < n && source[i] !== '=' && !isWs(source[i]) && source[i] !== '>' && source[i] !== '/') {
        i++;
      }
      const attrName = source.slice(attrStart, i);
      if (!attrName) {
        throw new Error(`Cannot safely edit invalid ${filename}: malformed attribute`);
      }
      skipWs();
      if (source[i] !== '=') {
        throw new Error(`Cannot safely edit invalid ${filename}: expected '=' after ${attrName}`);
      }
      i++;
      skipWs();
      const quote = source[i];
      if (quote !== '"' && quote !== "'") {
        throw new Error(`Cannot safely edit invalid ${filename}: unquoted attribute ${attrName}`);
      }
      i++;
      const valStart = i;
      const valEnd = source.indexOf(quote, i);
      if (valEnd === -1) {
        throw new Error(`Cannot safely edit invalid ${filename}: unclosed attribute ${attrName}`);
      }
      const rawVal = source.slice(valStart, valEnd);
      attrs.set(attrName, {
        value: decodeXmlEntities(rawVal),
        valueRange: { start: valStart, end: valEnd },
      });
      i = valEnd + 1;
    }

    if (!closedTag) {
      throw new Error(`Cannot safely edit invalid ${filename}: unclosed tag <${tag}`);
    }

    const parent = stack[stack.length - 1];
    const node: SpannedNode = {
      tag,
      attrs,
      children: [],
      parent: parent === root ? null : parent,
      range: { start: elemStart, end: i },
    };
    parent.children.push(node);
    if (!selfClosing) {
      stack.push(node);
    }
  }

  if (stack.length !== 1 || root.children.length !== 1) {
    throw new Error(`Cannot safely edit invalid ${filename}: unclosed or missing root element`);
  }
  return root.children[0];
}

function readXml(files: Map<string, Uint8Array>, name: string): { text: string; root: SpannedNode } {
  const data = files.get(name);
  if (!data) {
    throw new Error(
      `Missing ${name}. Choose the save00 folder for a saved run, not save_shared or an autosave alone.`,
    );
  }
  if (data.byteLength > MAX_XML_BYTES) {
    throw new Error(`${name} is too large to edit safely.`);
  }
  let text: string;
  try {
    text = utf8Decoder.decode(data);
  } catch {
    throw new Error(`${name} is not valid UTF-8`);
  }
  const root = parseSpannedXml(text, name);
  return { text, root };
}

function child(node: SpannedNode, tag: string): SpannedNode | undefined {
  return node.children.find((c) => c.tag === tag);
}

function attr(node: SpannedNode, name: string): string | undefined {
  return node.attrs.get(name)?.value;
}

function numAttr(node: SpannedNode, name: string): number | null {
  const raw = attr(node, name);
  if (raw === undefined || raw === '') return null;
  const v = Number(raw);
  return Number.isFinite(v) ? v : null;
}

function tagged(node: SpannedNode, tag: string): boolean {
  const raw = attr(node, 'tags') ?? '';
  return raw.split(',').includes(tag);
}

function* descendants(root: SpannedNode): Generator<SpannedNode> {
  yield root;
  for (const c of root.children) {
    yield* descendants(c);
  }
}

function getPlayerPosition(player: SpannedNode): [number, number] {
  const t = child(player, '_Transform');
  if (!t) throw new Error('Missing player transform');
  const x = numAttr(t, 'position.x');
  const y = numAttr(t, 'position.y');
  if (x === null) throw new Error('Invalid player X coordinate');
  if (y === null) throw new Error('Invalid player Y coordinate');
  if (Math.abs(x) >= 100_000_000 || Math.abs(y) >= 100_000_000) {
    throw new Error('Position outside the supported range');
  }
  return [x, y];
}

// Include indentation only if the entire element occupies its own lines.
function expandToOwnLines(s: string, r: TextRange): TextRange {
  const prevNl = s.lastIndexOf('\n', r.start - 1);
  const start = prevNl === -1 ? 0 : prevNl + 1;
  const nextNl = s.indexOf('\n', r.end);
  const end = nextNl === -1 ? r.end : nextNl + 1;
  if (s.slice(start, r.start).trim() === '' && s.slice(r.end, end).trim() === '') {
    return { start, end };
  }
  return r;
}

function isBase64Ascii(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    const ok =
      (c >= 65 && c <= 90) ||
      (c >= 97 && c <= 122) ||
      (c >= 48 && c <= 57) ||
      c === 43 || // '+'
      c === 47 || // '/'
      c === 61; // '='
    if (!ok) return false;
  }
  return true;
}

export function inspectRecoverySave(files: Map<string, Uint8Array>): RecoveryScan {
  const p = readXml(files, PLAYER_FILE);
  const w = readXml(files, WORLD_FILE);

  const player = p.root;
  if (player.tag !== 'Entity') {
    throw new Error('Not a Noita player entity');
  }
  const position = getPlayerPosition(player);

  const state = child(w.root, 'WorldStateComponent');
  if (!state) {
    throw new Error('Missing WorldStateComponent in world_state.xml');
  }

  const dmg = child(player, 'DamageModelComponent');
  let hp: [number, number] | null = null;
  if (dmg) {
    const cur = numAttr(dmg, 'hp');
    const max = numAttr(dmg, 'max_hp');
    if (cur !== null && max !== null) {
      hp = [cur * 25, max * 25];
    }
  }

  const wallet = child(player, 'WalletComponent');
  const gold = wallet ? (attr(wallet, 'money') ?? '—') : '—';

  const ew =
    tagged(player, 'ew_peer') ||
    w.text.includes('ew_player_count') ||
    p.text.includes('mods/quant.ew/');

  const activeRevival = [
    'ew_flag_notplayer_active',
    'ew_kill_player',
    'ew_flag_heart_picked_up',
  ].some((flag) => w.text.includes(flag));

  const movable =
    tagged(player, 'player_unit') &&
    hp !== null &&
    hp[0] > 0 &&
    !activeRevival &&
    !['ew_notplayer', 'polymorphed', 'polymorphed_player'].some((t) => tagged(player, t));

  const notes: string[] = [];
  if (!movable) {
    notes.push(
      'Not a confirmed living, normal player. Relocation and EW cleanup are locked to protect revival data.',
    );
  }

  const templeSet = new Map<string, [number, number]>();
  const deadEntries: SpannedNode[] = [];

  const globals = child(state, 'lua_globals');
  if (globals) {
    for (const e of globals.children) {
      if (e.tag !== 'E') continue;
      const key = attr(e, 'key') ?? '';
      if (key.startsWith('TEMPLE_ACTIVE_')) {
        const rest = key.slice('TEMPLE_ACTIVE_'.length);
        const sep = rest.indexOf('_');
        if (sep > 0) {
          const tx = Number(rest.slice(0, sep));
          const ty = Number(rest.slice(sep + 1));
          if (
            Number.isInteger(tx) &&
            Number.isInteger(ty) &&
            Math.abs(tx) < 100_000_000 &&
            Math.abs(ty) < 100_000_000
          ) {
            templeSet.set(`${tx},${ty}`, [tx, ty]);
          }
        }
      }
      if (key === 'ew_local_player_dead') {
        deadEntries.push(e);
      }
    }
  }

  let staleRange: TextRange | null = null;
  let snapshot = 0;
  if (deadEntries.length === 1) {
    const e = deadEntries[0];
    const val = attr(e, 'value') ?? '';
    if (
      movable &&
      ew &&
      attr(player, 'name') === 'DEBUG_NAME:player' &&
      val.startsWith('AAAAEURFQlVHX05BTUU6cGxheWVy') &&
      val.length > 128 &&
      val.length % 4 === 0 &&
      isBase64Ascii(val)
    ) {
      staleRange = expandToOwnLines(w.text, e.range);
      snapshot = val.length;
    }
  }
  if (deadEntries.length > 0 && staleRange === null) {
    notes.push(
      'An EW revival record was left untouched because its state or format is uncertain.',
    );
  }

  const duplicateRanges: TextRange[] = [];
  const duplicates: string[] = [];
  if (movable && ew) {
    for (const item of descendants(player)) {
      if (item.tag !== 'Entity') continue;
      const card = child(item, 'ItemActionComponent');
      if (!card) continue;
      let prev: string | null = null;
      for (const c of item.children) {
        const isTargetLua =
          c.tag === 'LuaComponent' &&
          attr(c, 'script_throw_item') === EW_ITEM_NOTIFY &&
          (attr(c, '_tags') ?? '').split(',').includes('ew_des_lua');
        if (!isTargetLua) {
          prev = null;
          continue;
        }
        const raw = p.text.slice(c.range.start, c.range.end);
        if (prev === raw) {
          duplicateRanges.push(expandToOwnLines(p.text, c.range));
          duplicates.push(attr(card, 'action_id') ?? 'spell');
        }
        prev = raw;
      }
    }
  }

  const markers = Array.from(templeSet.values()).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const terrain = inspectTerrain(files, markers, position);

  let spells = 0;
  let wands = 0;
  for (const n of descendants(player)) {
    if (n.tag === 'ItemActionComponent') spells++;
    if (n.tag === 'Entity' && tagged(n, 'wand')) wands++;
  }

  return {
    terrain,
    position,
    hp,
    gold,
    spells,
    wands,
    temples: markers.length,
    ew,
    movable,
    snapshot,
    duplicates,
    notes,
    staleRange,
    duplicateRanges,
  };
}

function applyTextEdits(
  text: string,
  changes: Array<{ range: TextRange; replacement: string }>,
): Uint8Array {
  const sorted = [...changes].sort((a, b) => a.range.start - b.range.start);
  let out = '';
  let pos = 0;
  for (const { range, replacement } of sorted) {
    if (range.start < pos || range.end < range.start || range.end > text.length) {
      throw new Error('Overlapping or invalid XML edits');
    }
    out += text.slice(pos, range.start);
    out += replacement;
    pos = range.end;
  }
  out += text.slice(pos);
  return utf8Encoder.encode(out);
}

function formatCoord(v: number): string {
  return v.toFixed(8).replace(/\.?0+$/, '') || '0';
}

/**
 * Returns a NEW file map with the selected recovery plan surgically applied to
 * `player.xml` and/or `world_state.xml`, leaving all other files untouched.
 */
export function applyRecoveryPlan(
  sourceFiles: Map<string, Uint8Array>,
  scan: RecoveryScan,
  plan: RecoveryPlan,
): Map<string, Uint8Array> {
  const files = new Map<string, Uint8Array>(sourceFiles);
  const p = readXml(files, PLAYER_FILE);

  const edits: Array<{ range: TextRange; replacement: string }> = [];
  if (plan.dedup) {
    for (const range of scan.duplicateRanges) {
      edits.push({ range, replacement: '' });
    }
  }

  let target: [number, number] = [scan.position[0], scan.position[1]];
  if (plan.relocate) {
    if (!scan.movable) {
      throw new Error('Cannot move a non-player or dead character');
    }
    const spot = scan.terrain.spots[plan.spot];
    if (!spot) {
      throw new Error('No verified Holy Mountain landing selected');
    }
    const [x, y] = scan.position;
    const dx = spot.x - Math.floor(x);
    const dy = spot.y - Math.floor(y);
    target = [x + dx, y + dy];

    for (const node of descendants(p.root)) {
      let ax: string;
      let ay: string;
      if (node.tag === '_Transform') {
        ax = 'position.x';
        ay = 'position.y';
      } else if (node.tag === 'VerletPhysicsComponent') {
        ax = 'm_position_previous.x';
        ay = 'm_position_previous.y';
      } else {
        continue;
      }

      const a = numAttr(node, ax);
      const b = numAttr(node, ay);
      if (a === null || b === null) continue;

      const isRootTransform = node.parent === p.root;
      if (
        !isRootTransform &&
        ((a === 0 && b === 0) || Math.abs(a - x) > 350 || Math.abs(b - y) > 350)
      ) {
        continue;
      }

      const attrX = node.attrs.get(ax);
      const attrY = node.attrs.get(ay);
      if (!attrX || !attrY) throw new Error('Missing coordinate attribute');
      edits.push({ range: attrX.valueRange, replacement: formatCoord(a + dx) });
      edits.push({ range: attrY.valueRange, replacement: formatCoord(b + dy) });
    }
  }

  if (edits.length > 0) {
    files.set(PLAYER_FILE, applyTextEdits(p.text, edits));
  }

  if (plan.clear) {
    const w = readXml(files, WORLD_FILE);
    if (!scan.staleRange) {
      throw new Error('No confirmed inactive snapshot');
    }
    files.set(WORLD_FILE, applyTextEdits(w.text, [{ range: scan.staleRange, replacement: '' }]));
  }

  // Post-edit verification (mirrors noita-recovery/src/model.rs)
  const verifiedPlayer = readXml(files, PLAYER_FILE);
  readXml(files, WORLD_FILE);
  const [vx, vy] = getPlayerPosition(verifiedPlayer.root);
  if (Math.abs(vx - target[0]) >= 1e-6 || Math.abs(vy - target[1]) >= 1e-6) {
    throw new Error('Position verification failed');
  }
  let verifiedSpells = 0;
  for (const n of descendants(verifiedPlayer.root)) {
    if (n.tag === 'ItemActionComponent') verifiedSpells++;
  }
  if (verifiedSpells !== scan.spells) {
    throw new Error('Inventory verification failed');
  }

  return files;
}
