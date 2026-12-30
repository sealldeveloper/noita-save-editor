import { describe, expect, it } from 'vitest';
import {
  applyRecoveryPlan,
  countRecoveryPlanEdits,
  createDemoRecoveryBundle,
  createRecommendedRecoveryPlan,
  decodeTerrainBlock,
  findLandingSpot,
  getRecoveryLogFindings,
  inspectRecoverySave,
  inspectTerrain,
  parseRecoveryLogText,
  TERRAIN_AIR,
  TERRAIN_BRICK,
  TERRAIN_UNKNOWN,
} from '../src/core';

const enc = new TextEncoder();
const dec = new TextDecoder('utf-8');

function block(bytes: Uint8Array, size: number): Uint8Array {
  const out = new Uint8Array(8 + bytes.byteLength);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, bytes.byteLength, true);
  dv.setUint32(4, size, true);
  out.set(bytes, 8);
  return out;
}

function makeSampleCorruptedFiles(): Map<string, Uint8Array> {
  const hook =
    '<LuaComponent _tags="ew_des_lua" script_throw_item="mods/quant.ew/files/system/entity_sync_helper/item_notify.lua"/>';
  const p = `<Entity name="DEBUG_NAME:player" tags="player_unit,ew_peer"><_Transform position.x="123.25" position.y="8756.5"/><DamageModelComponent hp="4" max_hp="4"/><Entity><ItemActionComponent action_id="I_SHOT"/>${hook}${hook}</Entity></Entity>`;
  const w = `<Entity><WorldStateComponent><lua_globals><E key="ew_local_player_dead" value="AAAAEURFQlVHX05BTUU6cGxheWVy${'A'.repeat(120)}"/></lua_globals><flags/></WorldStateComponent></Entity>`;
  return new Map([
    ['player.xml', enc.encode(p)],
    ['world_state.xml', enc.encode(w)],
  ]);
}

describe('Recovery log parser (logs.rs port)', () => {
  it('ignores older sessions and different world seeds', () => {
    const log = parseRecoveryLogText(
      'logger.txt',
      "World seed: 1\nLUA: Initial player entity: 1\nWorld seed: 2\ncouldn't find body with id: 2147483647\n",
    );
    expect(log.seed).toBe(2);
    expect(log.invalidBody).toBe(true);
    expect(log.spawned).toBe(false);
    expect(getRecoveryLogFindings(log, 1)[0]).toContain('Different');
    expect(getRecoveryLogFindings(log, 2)[0]).toContain('2147483647');
  });
});

describe('Recovery v24 terrain scanner (terrain.rs port)', () => {
  it('decodes FastLZ overlapping matches, extended lengths, and level-2 far offsets', () => {
    const budget = { remaining: 9000 };
    const short = block(new Uint8Array([0, 120, 224, 3, 0]), 13);
    expect(decodeTerrainBlock(short, budget)).toEqual(new Uint8Array(13).fill(120));

    // Level 2: one literal ('y'=121), repeat to 8192, then copy 3 at distance 8192
    const farPayload = new Uint8Array([
      32,
      121,
      224,
      ...new Array<number>(32).fill(255),
      22,
      0,
      63,
      255,
      0,
      0,
    ]);
    const far = block(farPayload, 8195);
    expect(decodeTerrainBlock(far, budget)).toEqual(new Uint8Array(8195).fill(121));
    // Budget exhausted now
    expect(() => decodeTerrainBlock(far, budget)).toThrow();
    expect(() => decodeTerrainBlock(block(new Uint8Array([0, 1, 224, 0, 1]), 10), { remaining: 1000 })).toThrow();
    expect(() => decodeTerrainBlock(short.subarray(0, short.length - 1), { remaining: 1000 })).toThrow();
  });

  it('validates indexed v24 chunk companions, material palette, and landing preview', () => {
    const demo = createDemoRecoveryBundle();
    const t = inspectTerrain(demo.files, [[-359, 8475]], [2446.37, 8718.05]);
    expect(t.issues).toEqual([]);
    expect(t.seed).toBe(789235);
    expect(t.chunks).toBe(1);
    expect(t.spots).toHaveLength(1);
    const spot = t.spots[0];
    expect([spot.x, spot.y]).toEqual([16, 8558]);
    expect(spot.preview.length).toBe(160 * 72);
    expect(spot.preview[67 * 160 + 80]).toBe(TERRAIN_BRICK);
    expect(spot.preview[0]).toBe(TERRAIN_UNKNOWN);

    // Corrupting a cell outside palette invalidates chunk
    const broken = new Map(demo.files);
    const petriCopy = new Uint8Array(broken.get('world/world_0_8192.png_petri')!);
    petriCopy[20] = 99;
    broken.set('world/world_0_8192.png_petri', petriCopy);
    expect(inspectTerrain(broken, [[-359, 8475]], [2446.37, 8718.05]).spots).toHaveLength(0);

    // Missing companion entities file invalidates chunk
    const missingEnt = new Map(demo.files);
    missingEnt.delete('world/entities_32000.bin');
    expect(inspectTerrain(missingEnt, [[-359, 8475]], [2446.37, 8718.05]).spots).toHaveLength(0);
  });

  it('handles negative coordinates and avoids hazards/blocked landings', () => {
    const cells = new Uint8Array(512 * 512).fill(TERRAIN_AIR);
    cells.fill(TERRAIN_BRICK, 131 * 512, 133 * 512);
    const grids = new Map<string, Uint8Array>([
      ['-1,0', new Uint8Array(cells)],
      ['0,0', new Uint8Array(cells)],
    ]);
    const anchor: [number, number] = [-375, 17];
    const spot = findLandingSpot(grids, anchor);
    expect(spot).not.toBeNull();
    expect([spot!.x, spot!.y]).toEqual([0, 100]);

    // Place hazard right at (0, 130) -> landing shifts outside +-12 horizontal clearance
    grids.get('0,0')![130 * 512] = 4;
    const alt = findLandingSpot(grids, anchor);
    expect(alt).not.toBeNull();
    expect(Math.abs(alt!.x)).toBeGreaterThan(12);

    // Flood entire shelf with water -> no valid landing
    for (const g of grids.values()) {
      g.fill(3, 130 * 512, 131 * 512);
    }
    expect(findLandingSpot(grids, anchor)).toBeNull();
    expect(findLandingSpot(new Map(), anchor)).toBeNull();
  });
});

describe('Recovery XML model & surgical edits (model.rs port)', () => {
  it('requires living normal player, applies surgical EW cleanups, and is idempotent', () => {
    const files = makeSampleCorruptedFiles();
    const scan = inspectRecoverySave(files);
    const plan = createRecommendedRecoveryPlan(scan);

    expect(countRecoveryPlanEdits(plan)).toBe(2);
    expect(scan.duplicates).toEqual(['I_SHOT']);
    expect(scan.terrain.spots).toHaveLength(0);
    expect(() => applyRecoveryPlan(files, scan, { ...plan, relocate: true })).toThrow();

    const patched = applyRecoveryPlan(files, scan, plan);
    const again = inspectRecoverySave(patched);
    expect(countRecoveryPlanEdits(createRecommendedRecoveryPlan(again))).toBe(0);
    expect(again.position).toEqual([123.25, 8756.5]);
    expect(again.spells).toBe(1);
    const playerText = dec.decode(patched.get('player.xml')!);
    expect(playerText.match(/script_throw_item/g)?.length).toBe(1);

    // Dead, active-revival, or polymorphed players must lock cleanup & relocation
    for (const [file, before, after] of [
      ['player.xml', 'hp="4"', 'hp="0"'],
      ['world_state.xml', '<flags/>', '<flags><string>ew_flag_notplayer_active</string></flags>'],
      ['player.xml', 'player_unit', 'polymorphed,player_unit'],
    ] as const) {
      const dead = makeSampleCorruptedFiles();
      const updated = dec.decode(dead.get(file)!).replace(before, after);
      dead.set(file, enc.encode(updated));
      const dScan = inspectRecoverySave(dead);
      expect(dScan.movable).toBe(false);
      expect(countRecoveryPlanEdits(createRecommendedRecoveryPlan(dScan))).toBe(0);
    }
  });

  it('relocates player & nearby attachments while preserving fractional coordinates', () => {
    const demo = createDemoRecoveryBundle();
    const scan = inspectRecoverySave(demo.files);
    expect(scan.terrain.spots).toHaveLength(1);
    const plan = { ...createRecommendedRecoveryPlan(scan), relocate: true, spot: 0 };
    expect(countRecoveryPlanEdits(plan)).toBe(3);

    const patched = applyRecoveryPlan(demo.files, scan, plan);
    const reopened = inspectRecoverySave(patched);
    // Original (2446.37, 8718.05) -> spot (16, 8558) preserving (.37, .05)!
    expect(reopened.position[0]).toBeCloseTo(16.37, 5);
    expect(reopened.position[1]).toBeCloseTo(8558.05, 5);
    expect(countRecoveryPlanEdits(createRecommendedRecoveryPlan(reopened))).toBe(0);
    // World chunks remain 100% untouched
    expect(patched.get('world/.stream_info')).toEqual(demo.files.get('world/.stream_info'));
  });

  it('refuses malformed XML without patching', () => {
    const files = makeSampleCorruptedFiles();
    files.set('player.xml', enc.encode('<Entity'));
    expect(() => inspectRecoverySave(files)).toThrow();
  });
});
