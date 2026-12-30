import type {
  FlaskItemData,
  FungalShift,
  PlayerData,
  SessionNumbersData,
  WandData,
  WandSpellEntry,
  WorldStateData,
} from '../types';
import {
  findChild,
  findChildren,
  parseXml,
  serializeXml,
  type XmlNode,
} from '../xml';
import {
  applyWandToNode,
  buildSpellEntityNode,
  parseSpellEntityNode,
  parseWandEntityNode,
} from './persistent';

const HP_SCALE = 25;

function num(v: string | undefined, fallback = 0): number {
  if (v === undefined || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function parseFlaskNode(node: XmlNode, id: string): FlaskItemData | null {
  const matInv = findChild(node, 'MaterialInventoryComponent');
  if (!matInv) return null;
  const itemComp = findChild(node, 'ItemComponent');
  const sucker = findChild(node, 'MaterialSuckerComponent');
  const countPerMat = findChild(matInv, 'count_per_material_type');
  const materials: Record<string, number> = {};
  if (countPerMat) {
    for (const m of findChildren(countPerMat, 'Material')) {
      const matName = m.attrs.material ?? '';
      const count = num(m.attrs.count, 0);
      if (matName && count > 0) {
        materials[matName] = count;
      }
    }
  }
  return {
    id,
    entityName: node.attrs.name || itemComp?.attrs.item_name || 'Flask / Pouch',
    tags: node.attrs.tags ?? '',
    slotX: num(itemComp?.attrs['inventory_slot.x'], 0),
    barrelSize: num(sucker?.attrs.barrel_size, 1000),
    materials,
    rawXml: serializeXml(node),
  };
}

function applyFlaskToNode(flask: FlaskItemData): XmlNode {
  const node = parseXml(flask.rawXml);
  const itemComp = findChild(node, 'ItemComponent');
  if (itemComp) {
    itemComp.attrs['inventory_slot.x'] = String(flask.slotX);
  }
  const sucker = findChild(node, 'MaterialSuckerComponent');
  if (sucker) {
    sucker.attrs.barrel_size = String(flask.barrelSize);
  }
  let matInv = findChild(node, 'MaterialInventoryComponent');
  if (!matInv) {
    matInv = { tag: 'MaterialInventoryComponent', attrs: {}, children: [], text: '' };
    node.children.push(matInv);
  }
  let countNode = findChild(matInv, 'count_per_material_type');
  if (!countNode) {
    countNode = { tag: 'count_per_material_type', attrs: {}, children: [], text: '' };
    matInv.children.push(countNode);
  }
  countNode.children = Object.entries(flask.materials)
    .filter(([, amt]) => amt > 0)
    .map(([material, count]) => ({
      tag: 'Material',
      attrs: { count: String(Math.round(count)), material },
      children: [],
      text: '',
    }));
  return node;
}

export function parsePlayerXml(
  xml: string,
  sourcePath: 'player.xml' | 'player.salakieli' = 'player.xml',
): PlayerData {
  const root = parseXml(xml);
  const transform = findChild(root, '_Transform');
  const dmg = findChild(root, 'DamageModelComponent');
  const wallet = findChild(root, 'WalletComponent');
  const dmgMultsNode = dmg ? findChild(dmg, 'damage_multipliers') : undefined;

  const damageMultipliers: Record<string, number> = {};
  if (dmgMultsNode) {
    for (const [k, v] of Object.entries(dmgMultsNode.attrs)) {
      damageMultipliers[k] = num(v, 1);
    }
  }

  const wands: WandData[] = [];
  const flasks: FlaskItemData[] = [];
  const inventorySpells: WandSpellEntry[] = [];

  const invQuick = root.children.find(
    (c) => c.tag === 'Entity' && c.attrs.name === 'inventory_quick',
  );
  if (invQuick) {
    let wIdx = 0;
    let fIdx = 0;
    for (const item of invQuick.children) {
      if (item.tag !== 'Entity') continue;
      const tags = (item.attrs.tags ?? '').split(',');
      if (tags.includes('wand') || findChild(item, 'AbilityComponent')?.attrs.use_gun_script === '1') {
        wands.push(parseWandEntityNode(item, `wand_${wIdx++}`));
      } else if (findChild(item, 'MaterialInventoryComponent')) {
        const fl = parseFlaskNode(item, `flask_${fIdx++}`);
        if (fl) flasks.push(fl);
      }
    }
  }

  const invFull = root.children.find(
    (c) => c.tag === 'Entity' && c.attrs.name === 'inventory_full',
  );
  if (invFull) {
    for (const item of invFull.children) {
      if (item.tag !== 'Entity') continue;
      const sp = parseSpellEntityNode(item);
      if (sp) inventorySpells.push(sp);
    }
    inventorySpells.sort((a, b) => a.slotX - b.slotX);
  }

  return {
    sourcePath,
    x: num(transform?.attrs['position.x'], 0),
    y: num(transform?.attrs['position.y'], 0),
    hp: Math.round(num(dmg?.attrs.hp, 4) * HP_SCALE * 100) / 100,
    maxHp: Math.round(num(dmg?.attrs.max_hp, 4) * HP_SCALE * 100) / 100,
    gold: num(wallet?.attrs.money, 0),
    goldSpent: num(wallet?.attrs.money_spent, 0),
    hasReachedInfiniteGold: wallet?.attrs.mHasReachedInf === '1',
    airInLungs: num(dmg?.attrs.air_in_lungs, 7),
    airInLungsMax: num(dmg?.attrs.air_in_lungs_max, 7),
    damageMultipliers,
    wands,
    inventorySpells,
    flasks,
    rawXml: xml,
  };
}

export function serializePlayerXml(player: PlayerData): string {
  const root = parseXml(player.rawXml);

  let transform = findChild(root, '_Transform');
  if (!transform) {
    transform = { tag: '_Transform', attrs: {}, children: [], text: '' };
    root.children.unshift(transform);
  }
  transform.attrs['position.x'] = String(player.x);
  transform.attrs['position.y'] = String(player.y);

  const dmg = findChild(root, 'DamageModelComponent');
  if (dmg) {
    dmg.attrs.hp = String(player.hp / HP_SCALE);
    dmg.attrs.max_hp = String(player.maxHp / HP_SCALE);
    dmg.attrs.air_in_lungs = String(player.airInLungs);
    dmg.attrs.air_in_lungs_max = String(player.airInLungsMax);
    let dmgMults = findChild(dmg, 'damage_multipliers');
    if (!dmgMults && Object.keys(player.damageMultipliers).length > 0) {
      dmgMults = { tag: 'damage_multipliers', attrs: {}, children: [], text: '' };
      dmg.children.push(dmgMults);
    }
    if (dmgMults) {
      for (const [k, v] of Object.entries(player.damageMultipliers)) {
        dmgMults.attrs[k] = String(v);
      }
    }
  }

  const wallet = findChild(root, 'WalletComponent');
  if (wallet) {
    wallet.attrs.money = String(Math.floor(player.gold));
    wallet.attrs.money_spent = String(Math.floor(player.goldSpent));
    wallet.attrs.mHasReachedInf = player.hasReachedInfiniteGold ? '1' : '0';
  }

  const invQuick = root.children.find(
    (c) => c.tag === 'Entity' && c.attrs.name === 'inventory_quick',
  );
  if (invQuick) {
    // Keep non-wand, non-flask children (e.g. tablets/stones/items) untouched
    const otherQuick = invQuick.children.filter((c) => {
      if (c.tag !== 'Entity') return true;
      const tags = (c.attrs.tags ?? '').split(',');
      const isWand =
        tags.includes('wand') || findChild(c, 'AbilityComponent')?.attrs.use_gun_script === '1';
      const isFlask = Boolean(findChild(c, 'MaterialInventoryComponent'));
      return !isWand && !isFlask;
    });
    const wandNodes = player.wands.map((w, idx) => {
      const wn = applyWandToNode(w);
      const itemComp = findChild(wn, 'ItemComponent');
      if (itemComp) itemComp.attrs['inventory_slot.x'] = String(idx);
      return wn;
    });
    const flaskNodes = player.flasks.map((f) => applyFlaskToNode(f));
    invQuick.children = [...otherQuick, ...wandNodes, ...flaskNodes];
  }

  const invFull = root.children.find(
    (c) => c.tag === 'Entity' && c.attrs.name === 'inventory_full',
  );
  if (invFull) {
    const otherFull = invFull.children.filter((c) => {
      if (c.tag !== 'Entity') return true;
      return !findChild(c, 'ItemActionComponent');
    });
    const spellNodes = player.inventorySpells.map((sp, idx) => buildSpellEntityNode(sp, idx));
    invFull.children = [...otherFull, ...spellNodes];
  }

  return serializeXml(root);
}

export function parseWorldStateXml(
  xml: string,
  sourcePath: 'world_state.xml' | 'world_state.salakieli' = 'world_state.xml',
): WorldStateData {
  const root = parseXml(xml);
  const comp = findChild(root, 'WorldStateComponent') ?? root;

  const orbsNode = findChild(comp, 'orbs_found_thisrun');
  const orbsFoundThisRun: number[] = [];
  if (orbsNode) {
    for (const p of findChildren(orbsNode, 'primitive')) {
      const v = Number(p.text.trim());
      if (Number.isFinite(v)) orbsFoundThisRun.push(v);
    }
  }

  const flagsNode = findChild(comp, 'flags');
  const flags: string[] = [];
  if (flagsNode) {
    for (const s of findChildren(flagsNode, 'string')) {
      const val = s.text.trim();
      if (val) flags.push(val);
    }
  }

  const luaNode = findChild(comp, 'lua_globals');
  const luaGlobals: Record<string, string> = {};
  if (luaNode) {
    for (const e of findChildren(luaNode, 'E')) {
      const k = e.attrs.key ?? '';
      if (k) luaGlobals[k] = e.attrs.value ?? '';
    }
  }

  const changedNode = findChild(comp, 'changed_materials');
  const changedMaterials: FungalShift[] = [];
  if (changedNode) {
    const strs = findChildren(changedNode, 'string').map((s) => s.text.trim());
    for (let i = 0; i + 1 < strs.length; i += 2) {
      changedMaterials.push({ from: strs[i], to: strs[i + 1] });
    }
  }

  return {
    sourcePath,
    time: num(comp.attrs.time, 0),
    timeTotal: num(comp.attrs.time_total, 0),
    dayCount: num(comp.attrs.day_count, 0),
    rain: num(comp.attrs.rain, 0),
    fog: num(comp.attrs.fog, 0),
    orbsFoundThisRun,
    flags,
    luaGlobals,
    changedMaterials,
    rawXml: xml,
  };
}

export function serializeWorldStateXml(ws: WorldStateData): string {
  const root = parseXml(ws.rawXml);
  const comp = findChild(root, 'WorldStateComponent') ?? root;

  comp.attrs.time = String(ws.time);
  comp.attrs.time_total = String(ws.timeTotal);
  comp.attrs.day_count = String(ws.dayCount);
  comp.attrs.rain = String(ws.rain);
  comp.attrs.fog = String(ws.fog);

  let orbsNode = findChild(comp, 'orbs_found_thisrun');
  if (!orbsNode) {
    orbsNode = { tag: 'orbs_found_thisrun', attrs: {}, children: [], text: '' };
    comp.children.push(orbsNode);
  }
  orbsNode.children = ws.orbsFoundThisRun.map((id) => ({
    tag: 'primitive',
    attrs: {},
    children: [],
    text: String(id),
  }));

  let flagsNode = findChild(comp, 'flags');
  if (!flagsNode) {
    flagsNode = { tag: 'flags', attrs: {}, children: [], text: '' };
    comp.children.push(flagsNode);
  }
  flagsNode.children = ws.flags.map((f) => ({
    tag: 'string',
    attrs: {},
    children: [],
    text: f,
  }));

  let luaNode = findChild(comp, 'lua_globals');
  if (!luaNode) {
    luaNode = { tag: 'lua_globals', attrs: {}, children: [], text: '' };
    comp.children.push(luaNode);
  }
  luaNode.children = Object.entries(ws.luaGlobals)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => ({
      tag: 'E',
      attrs: { key, value },
      children: [],
      text: '',
    }));

  let changedNode = findChild(comp, 'changed_materials');
  if (!changedNode) {
    changedNode = { tag: 'changed_materials', attrs: {}, children: [], text: '' };
    comp.children.push(changedNode);
  }
  changedNode.children = [];
  for (const shift of ws.changedMaterials) {
    changedNode.children.push({ tag: 'string', attrs: {}, children: [], text: shift.from });
    changedNode.children.push({ tag: 'string', attrs: {}, children: [], text: shift.to });
  }

  return serializeXml(root);
}

export function parseSessionNumbersXml(xml: string): SessionNumbersData {
  const root = parseXml(xml);
  return { attrs: { ...root.attrs }, rawXml: xml };
}

export function serializeSessionNumbersXml(
  tag: 'SessionNumbers' | 'MagicNumbers',
  data: SessionNumbersData,
): string {
  return serializeXml({ tag, attrs: data.attrs, children: [], text: '' });
}
