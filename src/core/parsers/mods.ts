import type { ModConfigEntry } from '../types';
import { findChildren, parseXml, serializeXml, type XmlNode } from '../xml';

export function parseModConfigXml(xml: string): ModConfigEntry[] {
  const root = parseXml(xml);
  const out: ModConfigEntry[] = [];
  for (const mod of findChildren(root, 'Mod')) {
    out.push({
      name: mod.attrs.name ?? '',
      enabled: mod.attrs.enabled === '1',
      settingsFoldOpen: mod.attrs.settings_fold_open === '1',
      workshopItemId: mod.attrs.workshop_item_id ?? '0',
    });
  }
  return out;
}

export function serializeModConfigXml(entries: ModConfigEntry[]): string {
  const root: XmlNode = {
    tag: 'Mods',
    attrs: {},
    text: '',
    children: entries.map((e) => ({
      tag: 'Mod',
      attrs: {
        enabled: e.enabled ? '1' : '0',
        name: e.name,
        settings_fold_open: e.settingsFoldOpen ? '1' : '0',
        workshop_item_id: e.workshopItemId || '0',
      },
      children: [],
      text: '',
    })),
  };
  return serializeXml(root);
}
