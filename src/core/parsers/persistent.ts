import type { WandData, WandSpellEntry } from '../types';
import { findChild, parseXml, serializeXml, type XmlNode } from '../xml';

function num(val: string | undefined, fallback = 0): number {
  if (val === undefined || val === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export function parseSpellEntityNode(node: XmlNode): WandSpellEntry | null {
  const actionComp = findChild(node, 'ItemActionComponent');
  if (!actionComp || !actionComp.attrs.action_id) return null;
  const itemComp = findChild(node, 'ItemComponent');
  return {
    actionId: actionComp.attrs.action_id,
    usesRemaining: num(itemComp?.attrs.uses_remaining, -1),
    permanentlyAttached: itemComp?.attrs.permanently_attached === '1',
    slotX: num(itemComp?.attrs['inventory_slot.x'], 0),
    rawEntityXml: serializeXml(node),
  };
}

export function buildSpellEntityNode(spell: WandSpellEntry, slotIndex: number): XmlNode {
  if (spell.rawEntityXml) {
    try {
      const node = parseXml(spell.rawEntityXml);
      const actionComp = findChild(node, 'ItemActionComponent');
      if (actionComp) {
        actionComp.attrs.action_id = spell.actionId;
      }
      const itemComp = findChild(node, 'ItemComponent');
      if (itemComp) {
        itemComp.attrs.uses_remaining = String(spell.usesRemaining);
        itemComp.attrs.permanently_attached = spell.permanentlyAttached ? '1' : '0';
        itemComp.attrs['inventory_slot.x'] = String(slotIndex);
      }
      return node;
    } catch {
      // Fall through to clean template
    }
  }

  return {
    tag: 'Entity',
    attrs: {
      _version: '1',
      name: '',
      serialize: '1',
      tags: 'card_action',
    },
    text: '',
    children: [
      {
        tag: '_Transform',
        attrs: {
          'position.x': '0',
          'position.y': '0',
          rotation: '0',
          'scale.x': '1',
          'scale.y': '1',
        },
        text: '',
        children: [],
      },
      {
        tag: 'ItemActionComponent',
        attrs: {
          _enabled: '0',
          _tags: 'enabled_in_world',
          action_id: spell.actionId,
        },
        text: '',
        children: [],
      },
      {
        tag: 'ItemComponent',
        attrs: {
          _enabled: '0',
          _tags: 'enabled_in_world',
          always_use_item_name_in_ui: '0',
          'inventory_slot.x': String(slotIndex),
          'inventory_slot.y': '0',
          is_equipable_forced: '0',
          is_frozen: '0',
          is_hittable_always: '0',
          is_identified: '1',
          is_pickable: '1',
          is_stackable: '0',
          permanently_attached: spell.permanentlyAttached ? '1' : '0',
          uses_remaining: String(spell.usesRemaining),
        },
        text: '',
        children: [],
      },
    ],
  };
}

export function parseWandEntityNode(node: XmlNode, id: string, filename?: string): WandData {
  const ability = findChild(node, 'AbilityComponent');
  const gunCfg = ability ? findChild(ability, 'gun_config') : undefined;
  const gunAct = ability ? findChild(ability, 'gunaction_config') : undefined;

  const spells: WandSpellEntry[] = [];
  for (const child of node.children) {
    if (child.tag === 'Entity') {
      const sp = parseSpellEntityNode(child);
      if (sp) spells.push(sp);
    }
  }
  spells.sort((a, b) => a.slotX - b.slotX);

  return {
    id,
    filename,
    name: node.attrs.name ?? '',
    uiName: ability?.attrs.ui_name ?? 'Wand',
    spriteFile: ability?.attrs.sprite_file ?? 'data/items_gfx/wands/wand_0001.png',
    shuffleDeckWhenEmpty: gunCfg?.attrs.shuffle_deck_when_empty === '1',
    actionsPerRound: num(gunCfg?.attrs.actions_per_round, 1),
    fireRateWait: num(gunAct?.attrs.fire_rate_wait, 10),
    reloadTime: num(gunCfg?.attrs.reload_time, num(ability?.attrs.reload_time_frames, 30)),
    manaMax: num(ability?.attrs.mana_max, 100),
    mana: num(ability?.attrs.mana, num(ability?.attrs.mana_max, 100)),
    manaChargeSpeed: num(ability?.attrs.mana_charge_speed, 30),
    deckCapacity: num(gunCfg?.attrs.deck_capacity, Math.max(spells.length, 4)),
    spreadDegrees: num(gunAct?.attrs.spread_degrees, 0),
    speedMultiplier: num(gunAct?.attrs.speed_multiplier, 1),
    spells,
    rawXml: serializeXml(node),
  };
}

export function parseWandXml(xml: string, id: string, filename?: string): WandData {
  const node = parseXml(xml);
  return parseWandEntityNode(node, id, filename);
}

export function applyWandToNode(wand: WandData): XmlNode {
  let node: XmlNode;
  try {
    node = parseXml(wand.rawXml);
  } catch {
    node = createBlankWandNode(wand);
  }

  let ability = findChild(node, 'AbilityComponent');
  if (!ability) {
    ability = { tag: 'AbilityComponent', attrs: {}, children: [], text: '' };
    node.children.push(ability);
  }
  ability.attrs.ui_name = wand.uiName;
  ability.attrs.sprite_file = wand.spriteFile;
  ability.attrs.mana_max = String(wand.manaMax);
  ability.attrs.mana = String(wand.mana);
  ability.attrs.mana_charge_speed = String(wand.manaChargeSpeed);
  ability.attrs.reload_time_frames = String(wand.reloadTime);

  let gunCfg = findChild(ability, 'gun_config');
  if (!gunCfg) {
    gunCfg = { tag: 'gun_config', attrs: {}, children: [], text: '' };
    ability.children.push(gunCfg);
  }
  gunCfg.attrs.shuffle_deck_when_empty = wand.shuffleDeckWhenEmpty ? '1' : '0';
  gunCfg.attrs.actions_per_round = String(wand.actionsPerRound);
  gunCfg.attrs.deck_capacity = String(wand.deckCapacity);
  gunCfg.attrs.reload_time = String(wand.reloadTime);

  let gunAct = findChild(ability, 'gunaction_config');
  if (!gunAct) {
    gunAct = { tag: 'gunaction_config', attrs: {}, children: [], text: '' };
    ability.children.push(gunAct);
  }
  gunAct.attrs.fire_rate_wait = String(wand.fireRateWait);
  gunAct.attrs.spread_degrees = String(wand.spreadDegrees);
  gunAct.attrs.speed_multiplier = String(wand.speedMultiplier);

  // Replace card_action child entities while keeping non-spell children intact
  const nonSpellChildren = node.children.filter((c) => {
    if (c.tag !== 'Entity') return true;
    return !findChild(c, 'ItemActionComponent');
  });
  const spellNodes = wand.spells.map((sp, idx) => buildSpellEntityNode(sp, idx));
  node.children = [...nonSpellChildren, ...spellNodes];

  return node;
}

export function serializeWandXml(wand: WandData): string {
  return serializeXml(applyWandToNode(wand));
}

export function createBlankWandNode(wand: Partial<WandData> = {}): XmlNode {
  return {
    tag: 'Entity',
    attrs: {
      _version: '1',
      name: wand.name ?? '',
      serialize: '1',
      tags: 'hittable,teleportable_NOT,wand',
    },
    text: '',
    children: [
      {
        tag: '_Transform',
        attrs: {
          'position.x': '0',
          'position.y': '0',
          rotation: '0',
          'scale.x': '1',
          'scale.y': '1',
        },
        text: '',
        children: [],
      },
      {
        tag: 'AbilityComponent',
        attrs: {
          _enabled: '0',
          amount_in_inventory: '1',
          base_item_file: 'data/entities/base_item.xml',
          click_to_use: '1',
          drop_as_item_on_death: '1',
          gun_level: '1',
          mIsInitialized: '1',
          mana: String(wand.mana ?? 200),
          mana_charge_speed: String(wand.manaChargeSpeed ?? 80),
          mana_max: String(wand.manaMax ?? 200),
          reload_time_frames: String(wand.reloadTime ?? 20),
          sprite_file: wand.spriteFile ?? 'data/items_gfx/wands/wand_0001.png',
          ui_name: wand.uiName ?? 'Custom Wand',
          use_gun_script: '1',
        },
        text: '',
        children: [
          {
            tag: 'gun_config',
            attrs: {
              actions_per_round: String(wand.actionsPerRound ?? 1),
              deck_capacity: String(wand.deckCapacity ?? 6),
              reload_time: String(wand.reloadTime ?? 20),
              shuffle_deck_when_empty: wand.shuffleDeckWhenEmpty ? '1' : '0',
            },
            text: '',
            children: [],
          },
          {
            tag: 'gunaction_config',
            attrs: {
              fire_rate_wait: String(wand.fireRateWait ?? 5),
              speed_multiplier: String(wand.speedMultiplier ?? 1),
              spread_degrees: String(wand.spreadDegrees ?? 0),
            },
            text: '',
            children: [],
          },
        ],
      },
      {
        tag: 'ItemComponent',
        attrs: {
          _enabled: '0',
          'inventory_slot.x': '0',
          'inventory_slot.y': '0',
          is_identified: '1',
          is_pickable: '1',
        },
        text: '',
        children: [],
      },
    ],
  };
}

export function createNewWand(id: string, filename?: string): WandData {
  const node = createBlankWandNode({
    uiName: 'Custom Wand',
    mana: 300,
    manaMax: 300,
    manaChargeSpeed: 100,
    deckCapacity: 6,
    reloadTime: 20,
    fireRateWait: 5,
    actionsPerRound: 1,
    shuffleDeckWhenEmpty: false,
    spreadDegrees: 0,
    speedMultiplier: 1,
  });
  const w = parseWandEntityNode(node, id, filename);
  w.spells = [
    {
      actionId: 'LIGHT_BULLET',
      usesRemaining: -1,
      permanentlyAttached: false,
      slotX: 0,
    },
  ];
  w.rawXml = serializeWandXml(w);
  return w;
}

/**
 * Deterministic fingerprint of a wand's functional stats & spells for deduplicating bones_new during merge.
 */
export function wandFingerprint(w: WandData): string {
  const spellSig = w.spells
    .map((s) => `${s.actionId}:${s.permanentlyAttached ? 'P' : 'N'}:${s.usesRemaining}`)
    .join(',');
  return [
    w.uiName,
    w.spriteFile,
    w.shuffleDeckWhenEmpty ? '1' : '0',
    w.actionsPerRound,
    w.fireRateWait,
    w.reloadTime,
    w.manaMax,
    w.manaChargeSpeed,
    w.deckCapacity,
    Math.round(w.spreadDegrees * 100),
    Math.round(w.speedMultiplier * 1000),
    spellSig,
  ].join('|');
}
