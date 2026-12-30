import { describe, expect, it } from 'vitest';
import {
  CATALOG,
  createDemoSave,
  createNewWand,
  decryptSalakieliText,
  detectSalakieliKind,
  encryptSalakieliText,
  exportNoitaSaveToFiles,
  exportNoitaSaveToZip,
  extractSpritesFromDataWak,
  fastlzCompressLevel1,
  fastlzDecompress,
  getWikiIconUrl,
  isVisibleUnderSpoilerMode,
  mergeNoitaSaves,
  parseModSettingsBin,
  parseNoitaSaveFromZip,
  parseWandXml,
  parseXml,
  serializeModSettingsBin,
  serializeWandXml,
  serializeXml,
  wandFingerprint,
} from '../src/core';

describe('salakieli AES-128-CTR', () => {
  it('detects all known salakieli file types', () => {
    expect(detectSalakieliKind('stats/_stats.salakieli')).toBe('stats');
    expect(detectSalakieliKind('stats/_streaks.salakieli')).toBe('stats');
    expect(detectSalakieliKind('session_numbers.salakieli')).toBe('session_numbers');
    expect(detectSalakieliKind('magic_numbers.salakieli')).toBe('session_numbers');
    expect(detectSalakieliKind('player.salakieli')).toBe('player');
    expect(detectSalakieliKind('world_state.salakieli')).toBe('world_state');
    expect(detectSalakieliKind('player.xml')).toBeNull();
  });

  it('round-trips encrypt and decrypt cleanly across all cipher kinds', async () => {
    const sampleXml = '<GameStats STATS_VERSION="4"><KEY_VALUE_STATS><E key="action_bomb" value="42"></E></KEY_VALUE_STATS></GameStats>\n';
    for (const kind of ['stats', 'session_numbers', 'player', 'world_state'] as const) {
      const enc = await encryptSalakieliText(sampleXml, kind);
      expect(enc.byteLength).toBe(new TextEncoder().encode(sampleXml).byteLength);
      const dec = await decryptSalakieliText(enc, kind);
      expect(dec).toBe(sampleXml);
    }
  });
});

describe('FastLZ and mod_settings.bin', () => {
  it('compresses and decompresses arbitrary repetitive buffers identically', () => {
    const payload = new TextEncoder().encode(
      'evaisa.randomspawn.last_biome|snowy wasteland|'.repeat(250) + 'unique_tail_123456789',
    );
    const compressed = fastlzCompressLevel1(payload);
    expect(compressed.byteLength).toBeLessThan(payload.byteLength);
    const decompressed = fastlzDecompress(compressed, payload.byteLength);
    expect(decompressed).toEqual(payload);
  });

  it('round-trips mod_settings.bin with bool, number, string, and none types', () => {
    const data = {
      version: 0,
      entries: [
        { key: 'mod.flag', valueType: 1 as const, value: true, nextValueType: 1 as const, nextValue: false },
        { key: 'mod.scale', valueType: 2 as const, value: 3.14159, nextValueType: 0 as const, nextValue: null },
        { key: 'mod.name', valueType: 3 as const, value: 'snowy wasteland', nextValueType: 3 as const, nextValue: 'mines' },
      ],
    };
    const bin = serializeModSettingsBin(data);
    const parsed = parseModSettingsBin(bin);
    expect(parsed).toEqual(data);
  });
});

describe('XML and Wand serialization', () => {
  it('parses and serializes XML preserving attributes and text nodes', () => {
    const xml = '<Entity name="world_state"><WorldStateComponent time="0.5"><flags><string>flag_a</string></flags></WorldStateComponent></Entity>';
    const ast = parseXml(xml);
    expect(ast.tag).toBe('Entity');
    expect(ast.attrs.name).toBe('world_state');
    const out = serializeXml(ast);
    const reparsed = parseXml(out);
    expect(reparsed.children[0].attrs.time).toBe('0.5');
    expect(reparsed.children[0].children[0].children[0].text).toBe('flag_a');
  });

  it('round-trips wand XML including always-cast spells and charges', () => {
    const wand = createNewWand('item1234', 'item1234.xml');
    wand.uiName = 'Spark Machine';
    wand.manaMax = 999;
    wand.shuffleDeckWhenEmpty = false;
    wand.spells = [
      { actionId: 'ADD_MANA', usesRemaining: -1, permanentlyAttached: true, slotX: 0 },
      { actionId: 'LIGHT_BULLET', usesRemaining: -1, permanentlyAttached: false, slotX: 1 },
      { actionId: 'BOMB', usesRemaining: 3, permanentlyAttached: false, slotX: 2 },
    ];
    const xml = serializeWandXml(wand);
    const parsed = parseWandXml(xml, 'item1234', 'item1234.xml');
    expect(parsed.uiName).toBe('Spark Machine');
    expect(parsed.manaMax).toBe(999);
    expect(parsed.spells).toHaveLength(3);
    expect(parsed.spells[0].permanentlyAttached).toBe(true);
    expect(parsed.spells[2].usesRemaining).toBe(3);
    expect(wandFingerprint(parsed)).toBe(wandFingerprint(wand));
  });
});

describe('Catalog and Spoiler-Safe filtering', () => {
  it('contains comprehensive official Noita catalog counts', () => {
    expect(CATALOG.spells.length).toBeGreaterThanOrEqual(450);
    expect(CATALOG.perks.length).toBeGreaterThanOrEqual(140);
    expect(CATALOG.enemies.length).toBeGreaterThanOrEqual(350);
    expect(CATALOG.enemies.filter((e) => e.inProgressMenu).length).toBeGreaterThanOrEqual(180);
    expect(CATALOG.materials.length).toBeGreaterThanOrEqual(400);
    expect(CATALOG.flags.length).toBeGreaterThanOrEqual(120);
    expect(CATALOG.orbs.length).toBeGreaterThanOrEqual(33);
  });

  it('hides undiscovered secrets in spoiler-safe mode and shows discovered ones', () => {
    expect(isVisibleUnderSpoilerMode(true, 'secret', false)).toBe(false);
    expect(isVisibleUnderSpoilerMode(true, 'secret', true)).toBe(true);
    expect(isVisibleUnderSpoilerMode(true, 'none', false)).toBe(true);
    expect(isVisibleUnderSpoilerMode(false, 'secret', false)).toBe(true);
  });

  it('resolves wiki sprite URLs and extracts sprites from Noita data.wak binary format', () => {
    expect(getWikiIconUrl('spell', 'data/ui_gfx/gun_actions/light_bullet.png')).toBe(
      'https://noita.wiki.gg/images/Spell_light_bullet.png',
    );
    expect(getWikiIconUrl('perk', 'data/ui_gfx/perk_icons/edit_wands_everywhere.png')).toBe(
      'https://noita.wiki.gg/images/Perk_edit_wands_everywhere.png',
    );
    expect(getWikiIconUrl('enemy', 'data/ui_gfx/animal_icons/zombie_weak.png')).toBe(
      'https://noita.wiki.gg/images/Monster_zombie_weak.png',
    );
    expect(getWikiIconUrl('wand', 'data/items_gfx/wands/wand_0654.png')).toBe(
      'https://noita.wiki.gg/images/Wand_0654.png',
    );

    // Construct a minimal synthetic WAK file with 1 sprite PNG and 1 non-sprite Lua file
    const enc = new TextEncoder();
    const p1 = enc.encode('data/ui_gfx/gun_actions/light_bullet.png');
    const p2 = enc.encode('data/scripts/test.lua');
    const d1 = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const d2 = enc.encode('print(1)');
    const tocEnd = 16 + (12 + p1.length) + (12 + p2.length);
    const wak = new Uint8Array(tocEnd + d1.length + d2.length);
    const dv = new DataView(wak.buffer);
    dv.setUint32(4, 2, true);
    let pos = 16;
    dv.setUint32(pos, tocEnd, true);
    dv.setUint32(pos + 4, d1.length, true);
    dv.setUint32(pos + 8, p1.length, true);
    pos += 12;
    wak.set(p1, pos);
    pos += p1.length;
    dv.setUint32(pos, tocEnd + d1.length, true);
    dv.setUint32(pos + 4, d2.length, true);
    dv.setUint32(pos + 8, p2.length, true);
    pos += 12;
    wak.set(p2, pos);
    wak.set(d1, tocEnd);
    wak.set(d2, tocEnd + d1.length);

    const extracted = extractSpritesFromDataWak(wak);
    expect(extracted.size).toBe(1);
    expect(extracted.get('data/ui_gfx/gun_actions/light_bullet.png')).toEqual(d1);
  });
});

describe('Save Archive ZIP round-trip & Two-PC Save Merger', () => {
  it('exports and re-imports a complete save archive via ZIP without data loss', async () => {
    const demo = createDemoSave('pc1');
    // Add an extra passthrough binary chunk to verify byte-for-byte preservation
    const fakeChunk = new Uint8Array([1, 2, 3, 4, 250, 251, 252]);
    demo.rawFiles.set('world/world_0_0.bin', fakeChunk);
    demo.activeRun.worldFilesCount = 1;
    demo.activeRun.worldBytes = fakeChunk.byteLength;

    const zipBytes = await exportNoitaSaveToZip(demo, true);
    const reloaded = await parseNoitaSaveFromZip(zipBytes, 'roundtrip.zip');

    expect(reloaded.warnings).toEqual([]);
    expect(reloaded.persistent.flags).toEqual(demo.persistent.flags);
    expect(reloaded.persistent.orbs).toEqual(demo.persistent.orbs);
    expect(reloaded.gameStats?.global?.enemies_killed).toBe(demo.gameStats?.global?.enemies_killed);
    expect(reloaded.activeRun.player?.hp).toBe(demo.activeRun.player?.hp);
    expect(reloaded.activeRun.player?.gold).toBe(demo.activeRun.player?.gold);
    expect(reloaded.activeRun.player?.wands).toHaveLength(1);
    expect(reloaded.activeRun.player?.flasks).toHaveLength(1);
    expect(reloaded.modSettings?.entries).toEqual(demo.modSettings?.entries);
    expect(reloaded.rawFiles.get('world/world_0_0.bin')).toEqual(fakeChunk);
  });

  it('merges two PC saves accurately with union flags/orbs, summed/maxed stats, deduped bones, and isolated world chunks', async () => {
    const pc1 = createDemoSave('pc1');
    const pc2 = createDemoSave('pc2');

    // Add duplicate wand + unique wand to bones
    const sharedWand = createNewWand('item1001', 'item1001.xml');
    sharedWand.uiName = 'Shared Ghost Wand';
    const pc2OnlyWand = createNewWand('item2002', 'item2002.xml');
    pc2OnlyWand.uiName = 'Laptop Ghost Wand';
    pc1.persistent.bones = [sharedWand];
    pc2.persistent.bones = [{ ...sharedWand, filename: 'item9999.xml', id: 'item9999' }, pc2OnlyWand];

    // Add distinct world chunks to ensure active run world isolation
    pc1.rawFiles.set('world/pc1_chunk.bin', new Uint8Array([11, 22]));
    pc2.rawFiles.set('world/pc2_chunk.bin', new Uint8Array([33, 44]));

    const result = mergeNoitaSaves(pc1, pc2, {
      flags: 'union',
      orbs: 'union',
      bones: 'union_dedup',
      keyValueStats: 'sum',
      globalStats: 'sum',
      highestStats: 'max',
      enemyStats: 'sum',
      activeRun: 'b',
      modConfig: 'union_prefer_a',
      modSettings: 'union_prefer_a',
    });

    // Flags unioned
    expect(result.merged.persistent.flags).toContain('action_bomb');
    expect(result.merged.persistent.flags).toContain('action_black_hole');
    // Orbs unioned: {0,1,2} U {0,2,3,5} = {0,1,2,3,5}
    expect(result.merged.persistent.orbs).toEqual(['0', '1', '2', '3', '5']);
    // Bones deduped: 2 unique wands, 1 duplicate skipped
    expect(result.merged.persistent.bones).toHaveLength(2);
    expect(result.summary.bonesDuplicatesSkipped).toBe(1);
    // Global stats summed
    expect(result.merged.gameStats?.global?.enemies_killed).toBe(412 + 295);
    expect(result.merged.gameStats?.global?.death_count).toBe(24 + 18);
    // Highest stats maxed
    expect(result.merged.gameStats?.highest?.gold).toBe(5400);
    expect(result.merged.gameStats?.highest?.enemies_killed).toBe(112);
    // Enemy stats summed
    expect(result.merged.enemyStats.zombie_weak.deaths).toBe(68 + 51);
    expect(result.merged.enemyStats.shotgunner_weak.deaths).toBe(33);
    // Mod settings unioned
    expect(result.merged.modSettings?.entries.map((e) => e.key)).toEqual([
      'demo.setting_a',
      'demo.setting_b',
    ]);
    // Active run & world chunks came ONLY from PC B
    expect(result.merged.activeRun.player?.gold).toBe(2450);
    const exportedFiles = await exportNoitaSaveToFiles(result.merged);
    expect(exportedFiles.has('world/pc2_chunk.bin')).toBe(true);
    expect(exportedFiles.has('world/pc1_chunk.bin')).toBe(false);

    // Also verify merged ZIP re-parses with zero warnings
    const zip = await exportNoitaSaveToZip(result.merged);
    const reparsed = await parseNoitaSaveFromZip(zip, 'merged.zip');
    expect(reparsed.warnings).toEqual([]);
    expect(reparsed.persistent.orbs).toEqual(['0', '1', '2', '3', '5']);
  });
});

describe('Optional local real-save verification', () => {
  it('round-trips and merges a local real Noita save when NOITA_REAL_SAMPLE is set', async () => {
    const sampleRoot = process.env.NOITA_REAL_SAMPLE;
    if (!sampleRoot) return;
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { parseNoitaSaveFromFiles } = await import('../src/core');

    const map = new Map<string, Uint8Array>();
    const walk = (dir: string) => {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) walk(full);
        else map.set(path.relative(sampleRoot, full), new Uint8Array(fs.readFileSync(full)));
      }
    };
    walk(sampleRoot);

    const save = await parseNoitaSaveFromFiles(map, 'real_sample');
    expect(save.warnings).toEqual([]);
    expect(save.persistent.flags.length).toBeGreaterThan(0);
    expect(save.gameStats?.global).not.toBeNull();
    expect(save.modSettings?.entries.length).toBeGreaterThan(0);

    const zip = await exportNoitaSaveToZip(save, true);
    const rt = await parseNoitaSaveFromZip(zip, 'roundtrip.zip');
    expect(rt.warnings).toEqual([]);
    expect(rt.persistent.flags).toEqual(save.persistent.flags);
    expect(rt.persistent.orbs).toEqual(save.persistent.orbs);
    expect(rt.persistent.bones.length).toBe(save.persistent.bones.length);
    expect(Object.keys(rt.enemyStats).length).toBe(Object.keys(save.enemyStats).length);
    expect(rt.sessions.length).toBe(save.sessions.length);
    expect(rt.modSettings).toEqual(save.modSettings);
    expect(rt.gameStats?.global?.enemies_killed).toBe(save.gameStats?.global?.enemies_killed);
    expect(rt.gameStats?.keyValueStats).toEqual(save.gameStats?.keyValueStats);

    const merged = mergeNoitaSaves(save, createDemoSave('pc2'));
    const mergedZip = await exportNoitaSaveToZip(merged.merged, true);
    const mergedRt = await parseNoitaSaveFromZip(mergedZip, 'merged.zip');
    expect(mergedRt.warnings).toEqual([]);
    expect(mergedRt.persistent.flags.length).toBeGreaterThanOrEqual(save.persistent.flags.length);
  });
});
