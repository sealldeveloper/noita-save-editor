/**
 * Native AES-128-CTR decryption and encryption for Noita `.salakieli` files.
 * Works identically in modern browsers and Node 22+ via Web Crypto API.
 */

export type SalakieliKind = 'stats' | 'session_numbers' | 'player' | 'world_state';

interface SalakieliKeySpec {
  key: string;
  iv: string;
}

const SALAKIELI_KEYS: Record<SalakieliKind, SalakieliKeySpec> = {
  stats: {
    key: 'SecretsOfTheAllSeeing',
    iv: 'ThreeEyesAreWatchingYou',
  },
  session_numbers: {
    key: 'KnowledgeIsTheHighestOfTheHighest',
    iv: 'WhoWouldntGiveEverythingForTrueKnowledge',
  },
  player: {
    key: 'WeSeeATrueSeekerOfKnowledge',
    iv: 'YouAreSoCloseToBeingEnlightened',
  },
  world_state: {
    key: 'TheTruthIsThatThereIsNothing',
    iv: 'MoreValuableThanKnowledge',
  },
};

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8');

function to16Bytes(str: string): Uint8Array<ArrayBuffer> {
  const raw = encoder.encode(str);
  const out = new Uint8Array(new ArrayBuffer(16));
  out.set(raw.subarray(0, 16));
  return out;
}

export function detectSalakieliKind(relPath: string): SalakieliKind | null {
  const norm = relPath.replace(/\\/g, '/').toLowerCase();
  const base = norm.split('/').pop() ?? norm;
  if (!base.endsWith('.salakieli')) return null;
  if (base === '_stats.salakieli' || base === '_streaks.salakieli') return 'stats';
  if (base === 'session_numbers.salakieli' || base === 'magic_numbers.salakieli') {
    return 'session_numbers';
  }
  if (base === 'player.salakieli') return 'player';
  if (base === 'world_state.salakieli') return 'world_state';
  return null;
}

async function runAesCtr(
  data: Uint8Array,
  kind: SalakieliKind,
  mode: 'encrypt' | 'decrypt',
): Promise<Uint8Array> {
  const spec = SALAKIELI_KEYS[kind];
  const keyBytes = to16Bytes(spec.key);
  const ivBytes = to16Bytes(spec.iv);
  const cryptoKey = await globalThis.crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'AES-CTR' },
    false,
    [mode],
  );
  const input = new Uint8Array(new ArrayBuffer(data.byteLength));
  input.set(data);
  const alg: AesCtrParams = {
    name: 'AES-CTR',
    counter: ivBytes,
    length: 128,
  };
  const result =
    mode === 'decrypt'
      ? await globalThis.crypto.subtle.decrypt(alg, cryptoKey, input)
      : await globalThis.crypto.subtle.encrypt(alg, cryptoKey, input);
  return new Uint8Array(result);
}

export async function decryptSalakieliBytes(
  data: Uint8Array,
  kind: SalakieliKind,
): Promise<Uint8Array> {
  return runAesCtr(data, kind, 'decrypt');
}

export async function encryptSalakieliBytes(
  data: Uint8Array,
  kind: SalakieliKind,
): Promise<Uint8Array> {
  return runAesCtr(data, kind, 'encrypt');
}

export async function decryptSalakieliText(
  data: Uint8Array,
  kind: SalakieliKind,
): Promise<string> {
  const bytes = await decryptSalakieliBytes(data, kind);
  return decoder.decode(bytes);
}

export async function encryptSalakieliText(
  text: string,
  kind: SalakieliKind,
): Promise<Uint8Array> {
  const bytes = encoder.encode(text);
  return encryptSalakieliBytes(bytes, kind);
}
