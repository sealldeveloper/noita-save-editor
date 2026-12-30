/**
 * Read-only inspection of Noita v24 terrain chunks (`world/.stream_info`, `area_*.bin`,
 * `entities_*.bin`, `world_*_*.png_petri`). Never treats missing cells as air.
 * Ported directly from `noita-recovery/src/terrain.rs`.
 */

export const TERRAIN_AIR = 0;
export const TERRAIN_SOLID = 1;
export const TERRAIN_BRICK = 2;
export const TERRAIN_WATER = 3;
export const TERRAIN_HAZARD = 4;
export const TERRAIN_UNKNOWN = 5;

export interface LandingSpot {
  x: number;
  y: number;
  anchor: [number, number];
  /** 160 × 72 row-major material category grid; player centered at (80, 36). */
  preview: Uint8Array;
}

export interface TerrainInspection {
  spots: LandingSpot[];
  issues: string[];
  /** Indexed chunks with a readable grid and both matching companions. */
  chunks: number;
  seed: number | null;
}

const SIDE = 512;
const CELLS = SIDE * SIDE;
const MAX_BLOCK_SIZE = 16 * 1024 * 1024;
const DEFAULT_SCAN_BUDGET = 1024 * 1024 * 1024;
const textDecoder = new TextDecoder('utf-8', { fatal: true });

class SliceReader {
  private view: DataView;
  pos = 0;

  constructor(private buf: Uint8Array) {
    this.view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  }

  get remaining(): number {
    return this.buf.byteLength - this.pos;
  }

  take(n: number): Uint8Array {
    if (n < 0 || this.pos + n > this.buf.byteLength) {
      throw new Error('truncated data');
    }
    const slice = this.buf.subarray(this.pos, this.pos + n);
    this.pos += n;
    return slice;
  }

  u8(): number {
    if (this.pos >= this.buf.byteLength) throw new Error('truncated data');
    return this.buf[this.pos++];
  }

  u16be(): number {
    if (this.pos + 2 > this.buf.byteLength) throw new Error('truncated data');
    const v = this.view.getUint16(this.pos, false);
    this.pos += 2;
    return v;
  }

  u32be(): number {
    if (this.pos + 4 > this.buf.byteLength) throw new Error('truncated data');
    const v = this.view.getUint32(this.pos, false);
    this.pos += 4;
    return v;
  }

  i32be(): number {
    if (this.pos + 4 > this.buf.byteLength) throw new Error('truncated data');
    const v = this.view.getInt32(this.pos, false);
    this.pos += 4;
    return v;
  }

  u32le(): number {
    if (this.pos + 4 > this.buf.byteLength) throw new Error('truncated data');
    const v = this.view.getUint32(this.pos, true);
    this.pos += 4;
    return v;
  }
}

/**
 * Decodes a Noita FastLZ-framed terrain block (8-byte LE [storedLen, uncompressedLen] + payload).
 * Supports both raw (uncompressed) blocks and FastLZ Level 1/2 streams with overlapping copies.
 */
export function decodeTerrainBlock(
  raw: Uint8Array,
  budget: { remaining: number },
): Uint8Array {
  const r = new SliceReader(raw);
  const stored = r.u32le();
  const size = r.u32le();
  if (stored !== r.remaining || stored === 0 || stored > size) {
    throw new Error('bad block lengths');
  }
  if (size > MAX_BLOCK_SIZE || size > budget.remaining) {
    throw new Error('terrain scan size limit exceeded');
  }
  budget.remaining -= size;

  if (stored === size) {
    return r.take(size);
  }

  const firstByte = raw[8];
  const level = (firstByte >> 5) + 1;
  if (level > 2) {
    throw new Error(`unsupported FastLZ level ${level}`);
  }

  const out = new Uint8Array(size);
  let outPos = 0;

  while (r.remaining > 0) {
    let ctrl = r.u8();
    if (outPos === 0) ctrl &= 31;
    const room = size - outPos;

    if (ctrl < 32) {
      if (ctrl >= room) throw new Error('literal exceeds block');
      const lit = r.take(ctrl + 1);
      out.set(lit, outPos);
      outPos += ctrl + 1;
      continue;
    }

    let len = (ctrl >> 5) + 2;
    if (len === 9) {
      for (;;) {
        const more = r.u8();
        len += more;
        if (len > room) throw new Error('match exceeds block');
        if (level === 1 || more !== 255) break;
      }
    }

    let dist = ((ctrl & 31) << 8) + r.u8() + 1;
    if (level === 2 && dist === 8192) {
      dist += r.u16be();
    }
    if (dist > outPos || len > room) {
      throw new Error('invalid FastLZ match');
    }

    let src = outPos - dist;
    for (let i = 0; i < len; i++) {
      out[outPos++] = out[src++];
    }
  }

  if (outPos !== size) {
    throw new Error('short FastLZ output');
  }
  return out;
}

interface StreamIndex {
  seed: number;
  token: Uint8Array;
  coords: Array<[number, number]>;
}

function parseStreamInfo(bytes: Uint8Array): StreamIndex {
  const r = new SliceReader(bytes);
  const version = r.u32be();
  if (version !== 24) {
    throw new Error(`unsupported world version ${version} (expected 24)`);
  }
  const seed = r.u32be();
  r.take(20);
  const n = r.u32be();
  if (n < 1 || n > 4096) {
    throw new Error(`unexpected terrain record count (${n})`);
  }
  if (r.u32be() !== 32) {
    throw new Error('unexpected world identifier length');
  }
  const token = r.take(32);
  r.take(49); // v24 metadata; chunk table starts at offset 117
  if (r.remaining !== n * 9) {
    throw new Error(`chunk table length does not match count (${n})`);
  }

  const coords: Array<[number, number]> = [];
  const seenCoords = new Set<string>();
  const seenIds = new Set<number>();

  for (let i = 0; i < n; i++) {
    const x = r.i32be();
    const y = r.i32be();
    const flag = r.u8();
    if (flag !== 1) {
      throw new Error(`unsupported chunk flag at ${x}, ${y}`);
    }
    if (Math.abs(x) > 4_000_000 || Math.abs(y) > 4_000_000) {
      throw new Error('invalid chunk origin');
    }
    const id = x + 2000 * y;
    if (id < -2147483648 || id > 2147483647) {
      throw new Error('bad area ID');
    }
    if (seenIds.has(id)) {
      throw new Error(`duplicate or ambiguous area ${id}`);
    }
    seenIds.add(id);
    const key = `${x},${y}`;
    if (!seenCoords.has(key)) {
      seenCoords.add(key);
      coords.push([x, y]);
    }
  }

  return { seed, token, coords };
}

function classifyMaterial(name: string): number {
  switch (name) {
    case 'air':
      return TERRAIN_AIR;
    case 'templebrick_static':
    case 'templebrick_noedge_static':
      return TERRAIN_BRICK;
    case 'water':
    case 'water_static':
      return TERRAIN_WATER;
    case 'blood':
    case 'acid':
    case 'fire':
    case 'lava':
    case 'oil':
    case 'poison':
    case 'steam':
    case 'smoke':
    case 'radioactive_liquid':
    case 'magic_liquid_teleportation':
      return TERRAIN_HAZARD;
    case 'soil':
    case 'rock':
    case 'sand':
    case 'wood':
    case 'ice':
    case 'snow':
    case 'grass':
      return TERRAIN_SOLID;
    default:
      if (name.endsWith('_gas') || name.startsWith('fire_')) return TERRAIN_HAZARD;
      if (name.endsWith('_static') || name.endsWith('_box2d')) return TERRAIN_SOLID;
      return TERRAIN_UNKNOWN;
  }
}

function parsePetri(bytes: Uint8Array): Uint8Array {
  const r = new SliceReader(bytes);
  if (r.u32be() !== 24) throw new Error('unsupported terrain version');
  if (r.u32be() !== 512 || r.u32be() !== 512) throw new Error('unexpected grid dimensions');

  const pixels = r.take(CELLS);
  const count = r.u32be();
  if (count < 1 || count > 128) throw new Error('invalid palette size');

  const palette = new Uint8Array(count);
  const names = new Set<string>();
  for (let i = 0; i < count; i++) {
    const len = r.u32be();
    if (len < 1 || len > 1024) throw new Error('invalid material name length');
    const name = textDecoder.decode(r.take(len));
    if (names.has(name) || name.includes('\0')) {
      throw new Error('invalid material palette');
    }
    names.add(name);
    palette[i] = classifyMaterial(name);
  }
  if (palette[0] !== TERRAIN_AIR) {
    throw new Error('palette lacks air at index zero');
  }

  const colors = r.u32be();
  let tagged = 0;
  const grid = new Uint8Array(CELLS);
  for (let i = 0; i < CELLS; i++) {
    const cell = pixels[i];
    if ((cell & 0x80) !== 0) tagged++;
    const idx = cell & 0x7f;
    if (idx >= count) throw new Error('cell outside palette');
    grid[i] = palette[idx];
  }
  if (colors !== tagged) throw new Error('custom color count mismatch');
  r.take(4 * colors);

  const bodies = r.u32be();
  if (r.remaining < 4 || bodies > Math.floor((r.remaining - 4) / 4)) {
    throw new Error('truncated terrain trailer');
  }
  return grid;
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  for (let i = 0; i < a.byteLength; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function readChunk(
  read: (path: string) => Uint8Array,
  coord: [number, number],
  token: Uint8Array,
): Uint8Array {
  const [x, y] = coord;
  const id = x + 2000 * y;

  const area = read(`world/area_${id}.bin`);
  if (area.byteLength < 20) {
    throw new Error(`area_${id}.bin header mismatch`);
  }
  const areaView = new DataView(area.buffer, area.byteOffset, area.byteLength);
  if (areaView.getInt32(4, false) !== id) {
    throw new Error(`area_${id}.bin header mismatch`);
  }

  const entities = read(`world/entities_${id}.bin`);
  const er = new SliceReader(entities);
  if (er.u32be() !== 2 || er.u32be() !== 32 || !bytesEqual(er.take(32), token)) {
    throw new Error(`entities_${id}.bin has a different version or world identifier`);
  }
  const entityCount = er.u32be();
  if (entityCount > er.remaining) {
    throw new Error(`truncated entities_${id}.bin`);
  }

  const petriPath = `world/world_${x * SIDE}_${y * SIDE}.png_petri`;
  try {
    return parsePetri(read(petriPath));
  } catch (err) {
    throw new Error(`${petriPath}: ${(err as Error).message}`);
  }
}

function divEuclid(a: number, b: number): number {
  return Math.floor(a / b);
}

function remEuclid(a: number, b: number): number {
  const r = a % b;
  return r < 0 ? r + b : r;
}

export function findLandingSpot(
  grids: Map<string, Uint8Array>,
  anchor: [number, number],
): LandingSpot | null {
  const at = (x: number, y: number): number => {
    const gx = divEuclid(x, SIDE);
    const gy = divEuclid(y, SIDE);
    const grid = grids.get(`${gx},${gy}`);
    if (!grid) return TERRAIN_UNKNOWN;
    return grid[remEuclid(y, SIDE) * SIDE + remEuclid(x, SIDE)];
  };

  const cx = anchor[0] + 375;
  const cy = anchor[1] + 83;
  let best: [number, number, number] | null = null;

  for (let x = cx - 112; x <= cx + 112; x++) {
    for (let floor = cy - 6; floor <= cy + 55; floor++) {
      if (at(x, floor) !== TERRAIN_BRICK || at(x, floor - 1) !== TERRAIN_AIR) continue;

      let shelfOk = true;
      for (let u = x - 8; u <= x + 8; u++) {
        if (at(u, floor) !== TERRAIN_BRICK || at(u, floor + 1) !== TERRAIN_BRICK) {
          shelfOk = false;
          break;
        }
      }
      if (!shelfOk) continue;

      let y = Math.max(floor - 35, Math.min(floor - 14, cy));
      for (let v = floor - 1; v >= y - 24; v--) {
        let blocked = false;
        for (let u = x - 12; u <= x + 12; u++) {
          if (at(u, v) !== TERRAIN_AIR) {
            blocked = true;
            break;
          }
        }
        if (blocked) {
          y = v + 25;
          break;
        }
      }

      if (y > floor - 14 || Math.abs(y - cy) > 20) continue;

      const distSq = (x - cx) * (x - cx) + (y - cy) * (y - cy);
      if (
        !best ||
        distSq < best[0] ||
        (distSq === best[0] && (x < best[1] || (x === best[1] && y < best[2])))
      ) {
        best = [distSq, x, y];
      }
    }
  }

  if (!best) return null;
  const [, x, y] = best;
  const preview = new Uint8Array(160 * 72);
  let p = 0;
  for (let row = y - 36; row < y + 36; row++) {
    for (let col = x - 80; col < x + 80; col++) {
      preview[p++] = at(col, row);
    }
  }
  return { x, y, anchor, preview };
}

export function inspectTerrain(
  files: Map<string, Uint8Array>,
  temples: Array<[number, number]>,
  pos: [number, number],
): TerrainInspection {
  const result: TerrainInspection = {
    spots: [],
    issues: [],
    chunks: 0,
    seed: null,
  };
  const budget = { remaining: DEFAULT_SCAN_BUDGET };

  const read = (path: string): Uint8Array => {
    const raw = files.get(path);
    if (!raw) throw new Error(`missing ${path}`);
    try {
      return decodeTerrainBlock(raw, budget);
    } catch (err) {
      throw new Error(`${path}: ${(err as Error).message}`);
    }
  };

  let index: StreamIndex;
  try {
    index = parseStreamInfo(read('world/.stream_info'));
  } catch (err) {
    result.issues.push(`World index (.stream_info): ${(err as Error).message}`);
    return result;
  }
  result.seed = index.seed;

  const anchors: Array<[number, number]> = [];
  const seenAnchors = new Set<string>();
  if (temples.length > 64 || !Number.isFinite(pos[0]) || !Number.isFinite(pos[1])) {
    result.issues.push('Cannot rank temples: excessive markers or invalid position');
  } else {
    for (const [tx, ty] of temples) {
      if (Math.abs(tx) < 100_000_000 && Math.abs(ty) < 100_000_000) {
        const key = `${tx},${ty}`;
        if (!seenAnchors.has(key)) {
          seenAnchors.add(key);
          anchors.push([tx, ty]);
        }
      } else {
        result.issues.push('Temple coordinates out of range');
      }
    }
  }

  const needed = new Set<string>();
  for (const [ax, ay] of anchors) {
    const cx = ax + 375;
    const cy = ay + 83;
    const minGx = divEuclid(cx - 192, SIDE);
    const maxGx = divEuclid(cx + 192, SIDE);
    const minGy = divEuclid(cy - 56, SIDE);
    const maxGy = divEuclid(cy + 56, SIDE);
    for (let gx = minGx; gx <= maxGx; gx++) {
      for (let gy = minGy; gy <= maxGy; gy++) {
        needed.add(`${gx},${gy}`);
      }
    }
  }

  const grids = new Map<string, Uint8Array>();
  let failures = 0;
  for (const coord of index.coords) {
    try {
      const grid = readChunk(read, coord, index.token);
      result.chunks++;
      const key = `${coord[0]},${coord[1]}`;
      if (needed.has(key)) {
        grids.set(key, grid);
      }
    } catch (err) {
      failures++;
      if (failures <= 8) {
        result.issues.push(`Chunk (${coord[0]}, ${coord[1]}): ${(err as Error).message}`);
      }
    }
  }
  if (failures > 8) {
    result.issues.push(`${failures - 8} more unreadable terrain chunks`);
  }

  let savedPetri = 0;
  for (const k of files.keys()) {
    if (k.startsWith('world/world_') && k.endsWith('.png_petri')) savedPetri++;
  }
  if (savedPetri > index.coords.length) {
    result.issues.push('Extra terrain files not listed in .stream_info were ignored');
  }

  for (const anchor of anchors) {
    const spot = findLandingSpot(grids, anchor);
    if (spot) result.spots.push(spot);
  }
  result.spots.sort((a, b) => {
    const da = Math.hypot(a.x - pos[0], a.y - pos[1]);
    const db = Math.hypot(b.x - pos[0], b.y - pos[1]);
    return da - db;
  });

  return result;
}
