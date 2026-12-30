/**
 * Asset / Sprite Resolver for Noita spells, perks, enemies, and wands.
 *
 * Resolution order:
 * 1. Local browser-extracted sprites from an optional user-dropped `data.wak` (100% offline, instant, zero rate limits).
 * 2. Official Noita Wiki (`https://noita.wiki.gg/images/...`) image URLs derived from each item's canonical sprite path.
 */

export type SpriteAssetKind = 'spell' | 'perk' | 'enemy' | 'wand';

const WIKI_IMAGE_BASE = 'https://noita.wiki.gg/images/';

export function getWikiIconUrl(
  kind: SpriteAssetKind,
  spritePath: string | null | undefined,
  fallbackId?: string,
): string | null {
  const baseName = spritePath
    ? spritePath.replace(/\\/g, '/').split('/').pop() ?? ''
    : fallbackId
      ? `${fallbackId.toLowerCase()}.png`
      : '';

  if (!baseName) return null;
  const cleanPng = baseName.endsWith('.png') ? baseName : `${baseName}.png`;

  switch (kind) {
    case 'spell':
      return `${WIKI_IMAGE_BASE}Spell_${cleanPng}`;
    case 'perk':
      return `${WIKI_IMAGE_BASE}Perk_${cleanPng}`;
    case 'enemy':
      return `${WIKI_IMAGE_BASE}Monster_${cleanPng}`;
    case 'wand': {
      // data/items_gfx/wands/wand_0654.png -> Wand_0654.png
      const cap = cleanPng.charAt(0).toUpperCase() + cleanPng.slice(1);
      return `${WIKI_IMAGE_BASE}${cap}`;
    }
  }
}

export interface LocalSpritePack {
  sourceName: string;
  count: number;
  /** Map from normalized Noita data path (e.g. "data/ui_gfx/gun_actions/light_bullet.png") to object URL */
  urls: Map<string, string>;
  revokeAll: () => void;
}

const SPRITE_PREFIXES = [
  'data/ui_gfx/gun_actions/',
  'data/ui_gfx/perk_icons/',
  'data/ui_gfx/animal_icons/',
  'data/items_gfx/wands/',
];

/**
 * Parses a local Noita `data.wak` file directly in the browser and extracts ONLY
 * lightweight UI sprite PNGs (spells, perks, enemies, wands) into in-memory `Uint8Array`s.
 */
export function extractSpritesFromDataWak(wakBytes: Uint8Array): Map<string, Uint8Array> {
  if (wakBytes.byteLength < 16) {
    throw new Error('data.wak is too small to be a valid Noita WAK archive');
  }
  const view = new DataView(wakBytes.buffer, wakBytes.byteOffset, wakBytes.byteLength);
  const decoder = new TextDecoder('utf-8');
  const count = view.getUint32(4, true);
  let pos = 16;

  const out = new Map<string, Uint8Array>();
  for (let i = 0; i < count; i++) {
    if (pos + 12 > wakBytes.byteLength) {
      throw new Error(`data.wak TOC truncated at entry ${i}/${count}`);
    }
    const offset = view.getUint32(pos, true);
    const size = view.getUint32(pos + 4, true);
    const pathLen = view.getUint32(pos + 8, true);
    pos += 12;
    if (pos + pathLen > wakBytes.byteLength) {
      throw new Error(`data.wak path truncated at entry ${i}/${count}`);
    }
    const relPath = decoder.decode(wakBytes.subarray(pos, pos + pathLen));
    pos += pathLen;

    if (
      relPath.endsWith('.png') &&
      SPRITE_PREFIXES.some((prefix) => relPath.startsWith(prefix)) &&
      offset + size <= wakBytes.byteLength
    ) {
      out.set(relPath, wakBytes.subarray(offset, offset + size));
    }
  }

  return out;
}

export function buildLocalSpritePack(wakBytes: Uint8Array, sourceName = 'data.wak'): LocalSpritePack {
  const sprites = extractSpritesFromDataWak(wakBytes);
  const urls = new Map<string, string>();
  for (const [path, png] of sprites.entries()) {
    const copy = new Uint8Array(new ArrayBuffer(png.byteLength));
    copy.set(png);
    const url = URL.createObjectURL(new Blob([copy], { type: 'image/png' }));
    urls.set(path, url);
  }
  return {
    sourceName,
    count: urls.size,
    urls,
    revokeAll: () => {
      for (const u of urls.values()) URL.revokeObjectURL(u);
    },
  };
}

export function resolveSpriteUrl(
  kind: SpriteAssetKind,
  spritePath: string | null | undefined,
  localSprites: LocalSpritePack | null,
  fallbackId?: string,
): string | null {
  if (localSprites && spritePath) {
    const norm = spritePath.replace(/\\/g, '/');
    const hit = localSprites.urls.get(norm);
    if (hit) return hit;
  }
  return getWikiIconUrl(kind, spritePath, fallbackId);
}
