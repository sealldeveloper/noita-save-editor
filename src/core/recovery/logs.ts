/**
 * Targeted parser for Noita `logger.txt` and Entangled Worlds `ew_log.txt`.
 * Ported directly from `noita-recovery/src/logs.rs`: interprets high-confidence
 * diagnostic markers rather than arbitrary "error" strings.
 */

export interface RecoveryLog {
  name: string;
  seed: number | null;
  spawned: boolean;
  peers: boolean;
  invalidBody: boolean;
  minions: boolean;
  disconnected: boolean;
  autosave: boolean;
  truncated: boolean;
}

const LOG_SCAN_LIMIT_BYTES = 8 * 1024 * 1024;
const decoder = new TextDecoder('utf-8');

export function parseRecoveryLogText(name: string, text: string, truncated = false): RecoveryLog {
  let state: RecoveryLog = {
    name,
    seed: null,
    spawned: false,
    peers: false,
    invalidBody: false,
    minions: false,
    disconnected: false,
    autosave: false,
    truncated,
  };

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.startsWith('World seed: ')) {
      const parsed = Number(trimmed.slice('World seed: '.length).trim());
      state = {
        name,
        seed: Number.isInteger(parsed) && parsed >= 0 && parsed <= 0xffffffff ? parsed : null,
        spawned: false,
        peers: false,
        invalidBody: false,
        minions: false,
        disconnected: false,
        autosave: false,
        truncated,
      };
    }
    if (line.includes('Initial player entity:')) state.spawned = true;
    if (line.includes('Spawning player for ')) state.peers = true;
    if (line.includes("couldn't find body with id: 2147483647")) state.invalidBody = true;
    if (line.includes('got perk Homunculus') || line.includes('got perk Lukki Minion')) {
      state.minions = true;
    }
    if (line.includes('DEBUG_LOADED_FROM_AUTOSAVE: 1')) state.autosave = true;
    if (
      line.includes('socket dropped') ||
      line.includes('Connection reset') ||
      line.includes('os error 10054')
    ) {
      state.disconnected = true;
    }
  }

  return state;
}

export function parseRecoveryLogBytes(name: string, bytes: Uint8Array): RecoveryLog {
  const truncated = bytes.byteLength > LOG_SCAN_LIMIT_BYTES;
  const slice = truncated ? bytes.subarray(bytes.byteLength - LOG_SCAN_LIMIT_BYTES) : bytes;
  return parseRecoveryLogText(name, decoder.decode(slice), truncated);
}

export function getRecoveryLogFindings(log: RecoveryLog, worldSeed: number | null): string[] {
  if (worldSeed !== null && log.seed !== null && worldSeed !== log.seed) {
    return ['Different world seed. Ignoring this log.'];
  }
  const notes: string[] = [];
  if (log.autosave) {
    notes.push('Loaded an autosave. These edits only affect normal Continue.');
  }
  if (log.spawned && log.peers) {
    notes.push('Player loaded and teammates joined. Try Continue again before editing.');
  }
  if (log.invalidBody) {
    notes.push(
      'Missing physics body 2147483647. This may be a runtime sync issue, not save damage.',
    );
  }
  if (log.minions) {
    notes.push(
      'Peer minion perk reported. If crashes recur, try rejoining without that peer first.',
    );
  }
  if (log.disconnected) {
    notes.push('Connection dropped. Check that the host and proxy are still connected.');
  }
  if (notes.length === 0) {
    notes.push('No recognized crash pattern in this log.');
  }
  if (log.truncated) {
    notes.push('Only the last 8 MiB were scanned.');
  }
  return notes;
}
