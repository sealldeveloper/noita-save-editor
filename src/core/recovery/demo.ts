import { parseRecoveryLogText, type RecoveryLog } from './logs';

function wrapBlock(content: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + content.byteLength);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, content.byteLength, true);
  dv.setUint32(4, content.byteLength, true);
  out.set(content, 8);
  return out;
}

/**
 * Generates a synthetic, spoiler-free demo corrupted save (`save00`) with:
 * - An inactive serialized Entangled Worlds death snapshot (`ew_local_player_dead`)
 * - Duplicate byte-identical adjacent EW spell throw callbacks on a spell
 * - A valid Noita v24 Holy Mountain terrain chunk near a `TEMPLE_ACTIVE` marker
 *   for live 160×72 landing preview testing
 */
export function createDemoRecoveryBundle(): {
  label: string;
  files: Map<string, Uint8Array>;
  logs: RecoveryLog[];
} {
  const enc = new TextEncoder();
  const hook =
    '      <LuaComponent _tags="ew_des_lua" script_throw_item="mods/quant.ew/files/system/entity_sync_helper/item_notify.lua" />';

  const playerXml = `<Entity name="DEBUG_NAME:player" tags="player_unit,ew_peer">
  <_Transform position.x="2446.37" position.y="8718.05" rotation="0" scale.x="1" scale.y="1" />
  <DamageModelComponent hp="4" max_hp="6" />
  <WalletComponent money="1840" />
  <Entity name="inventory_quick">
    <Entity tags="wand">
      <_Transform position.x="2446.37" position.y="8718.05" />
      <Entity tags="card_action">
        <ItemActionComponent action_id="LIGHT_BULLET" />
${hook}
${hook}
      </Entity>
      <Entity tags="card_action">
        <ItemActionComponent action_id="CHAINSAW" />
      </Entity>
    </Entity>
  </Entity>
</Entity>
`;

  const worldStateXml = `<Entity name="world_state">
  <WorldStateComponent time="0.32" day_count="1">
    <lua_globals>
      <E key="TEMPLE_ACTIVE_-359_8475" value="1" />
      <E key="ew_player_count" value="2" />
      <E key="ew_local_player_dead" value="AAAAEURFQlVHX05BTUU6cGxheWVy${'A'.repeat(160)}" />
    </lua_globals>
    <flags />
  </WorldStateComponent>
</Entity>
`;

  // Construct a valid Noita v24 world index (.stream_info) + 1 Holy Mountain chunk at (0, 16) -> y=[8192..8704)
  const index = new Uint8Array(117 + 9);
  const idv = new DataView(index.buffer);
  idv.setUint32(0, 24, false); // version 24
  idv.setUint32(4, 789235, false); // world seed
  idv.setUint32(28, 1, false); // 1 chunk
  idv.setUint32(32, 32, false); // 32-byte token length
  // token bytes [36..68] = zeros
  // chunk table starts at 117: (x=0, y=16, flag=1)
  idv.setInt32(117, 0, false);
  idv.setInt32(121, 16, false);
  index[125] = 1;

  const areaId = 0 + 2000 * 16; // 32000
  const area = new Uint8Array(20);
  new DataView(area.buffer).setInt32(4, areaId, false);

  const entities = new Uint8Array(44);
  const edv = new DataView(entities.buffer);
  edv.setUint32(0, 2, false); // version 2
  edv.setUint32(4, 32, false); // token length 32

  // 512x512 petri grid for chunk (0, 16): world y = 8192 + row
  // Anchor (-359, 8475) -> center (16, 8558) -> row = 8558 - 8192 = 366
  const palette = ['air', 'templebrick_static', 'water', 'rock'];
  const cells = 512 * 512;
  const grid = new Uint8Array(cells); // 0 = air
  // Solid rock ceiling above row 318 and below row 412
  grid.fill(3, 0, 318 * 512);
  grid.fill(3, 412 * 512, cells);
  // Brick ceiling & floor for the Holy Mountain chamber
  grid.fill(1, 318 * 512, 324 * 512);
  grid.fill(1, 397 * 512, 412 * 512);
  // Add a shallow water pool on the right side of the preview (col 65..110, row 392..397)
  for (let r = 392; r < 397; r++) {
    grid.fill(2, r * 512 + 65, r * 512 + 110);
  }
  // Brick wall on far right
  for (let r = 324; r < 397; r++) {
    grid.fill(1, r * 512 + 110, r * 512 + 125);
  }

  let paletteByteLen = 4;
  for (const name of palette) paletteByteLen += 4 + name.length;
  const petri = new Uint8Array(12 + cells + paletteByteLen + 12);
  const pdv = new DataView(petri.buffer);
  pdv.setUint32(0, 24, false);
  pdv.setUint32(4, 512, false);
  pdv.setUint32(8, 512, false);
  petri.set(grid, 12);
  let pos = 12 + cells;
  pdv.setUint32(pos, palette.length, false);
  pos += 4;
  for (const name of palette) {
    const nb = enc.encode(name);
    pdv.setUint32(pos, nb.byteLength, false);
    pos += 4;
    petri.set(nb, pos);
    pos += nb.byteLength;
  }
  // 0 custom colors, 0 physics bodies, 4-byte trailer padding (all zeros already)

  const files = new Map<string, Uint8Array>([
    ['player.xml', enc.encode(playerXml)],
    ['world_state.xml', enc.encode(worldStateXml)],
    ['world/.stream_info', wrapBlock(index)],
    [`world/area_${areaId}.bin`, wrapBlock(area)],
    [`world/entities_${areaId}.bin`, wrapBlock(entities)],
    ['world/world_0_8192.png_petri', wrapBlock(petri)],
  ]);

  const demoLog = parseRecoveryLogText(
    'logger.txt',
    [
      'World seed: 789235',
      'LUA: Initial player entity: 123',
      'Spawning player for peer_2',
      "couldn't find body with id: 2147483647",
    ].join('\n'),
  );

  return {
    label: 'Demo Corrupted Run (EW)',
    files,
    logs: [demoLog],
  };
}
