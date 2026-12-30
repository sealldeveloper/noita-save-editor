import { fastlzCompressLevel1, fastlzDecompress } from './fastlz';
import type { ModSettingEntry, ModSettingsData, ModSettingType, ModSettingValue } from './types';

const textDecoder = new TextDecoder('utf-8');
const textEncoder = new TextEncoder();

class BinReader {
  private view: DataView;
  pos = 0;

  constructor(private bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  get length(): number {
    return this.bytes.byteLength;
  }

  u32be(): number {
    const v = this.view.getUint32(this.pos, false);
    this.pos += 4;
    return v;
  }

  f64be(): number {
    const v = this.view.getFloat64(this.pos, false);
    this.pos += 8;
    return v;
  }

  str(): string {
    const len = this.u32be();
    if (this.pos + len > this.bytes.byteLength) {
      throw new Error(`mod_settings.bin string length ${len} exceeds buffer at ${this.pos}`);
    }
    const slice = this.bytes.subarray(this.pos, this.pos + len);
    this.pos += len;
    return textDecoder.decode(slice);
  }

  readTypedValue(t: ModSettingType): ModSettingValue {
    switch (t) {
      case 0:
        return null;
      case 1:
        return this.u32be() !== 0;
      case 2:
        return this.f64be();
      case 3:
        return this.str();
      default:
        throw new Error(`Unknown mod_settings value type: ${t as number} at offset ${this.pos}`);
    }
  }
}

class BinWriter {
  private chunks: Uint8Array[] = [];
  private totalLen = 0;

  private push(arr: Uint8Array) {
    this.chunks.push(arr);
    this.totalLen += arr.byteLength;
  }

  u32be(v: number) {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, v >>> 0, false);
    this.push(b);
  }

  f64be(v: number) {
    const b = new Uint8Array(8);
    new DataView(b.buffer).setFloat64(0, v, false);
    this.push(b);
  }

  str(s: string) {
    const enc = textEncoder.encode(s);
    this.u32be(enc.byteLength);
    this.push(enc);
  }

  writeTypedValue(t: ModSettingType, val: ModSettingValue) {
    switch (t) {
      case 0:
        break;
      case 1:
        this.u32be(val ? 1 : 0);
        break;
      case 2:
        this.f64be(typeof val === 'number' ? val : Number(val ?? 0));
        break;
      case 3:
        this.str(typeof val === 'string' ? val : String(val ?? ''));
        break;
    }
  }

  finish(): Uint8Array {
    const out = new Uint8Array(this.totalLen);
    let offset = 0;
    for (const c of this.chunks) {
      out.set(c, offset);
      offset += c.byteLength;
    }
    return out;
  }
}

export function parseModSettingsBin(raw: Uint8Array): ModSettingsData {
  if (raw.byteLength < 8) {
    throw new Error('mod_settings.bin is smaller than 8-byte header');
  }
  const hdr = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const compressedLen = hdr.getUint32(0, true);
  const uncompressedLen = hdr.getUint32(4, true);
  if (8 + compressedLen > raw.byteLength) {
    throw new Error(
      `mod_settings.bin header compressedLen=${compressedLen} exceeds file size ${raw.byteLength}`,
    );
  }
  const decompressed = fastlzDecompress(raw.subarray(8, 8 + compressedLen), uncompressedLen);
  const r = new BinReader(decompressed);
  const version = r.u32be();
  const count = r.u32be();
  const entries: ModSettingEntry[] = [];
  for (let i = 0; i < count; i++) {
    const key = r.str();
    const valueType = r.u32be() as ModSettingType;
    const nextValueType = r.u32be() as ModSettingType;
    const value = r.readTypedValue(valueType);
    const nextValue = r.readTypedValue(nextValueType);
    entries.push({ key, valueType, value, nextValueType, nextValue });
  }
  return { version, entries };
}

export function serializeModSettingsBin(data: ModSettingsData): Uint8Array {
  const w = new BinWriter();
  w.u32be(data.version);
  w.u32be(data.entries.length);
  for (const e of data.entries) {
    w.str(e.key);
    w.u32be(e.valueType);
    w.u32be(e.nextValueType);
    w.writeTypedValue(e.valueType, e.value);
    w.writeTypedValue(e.nextValueType, e.nextValue);
  }
  const uncompressed = w.finish();
  const compressed = fastlzCompressLevel1(uncompressed);
  const out = new Uint8Array(8 + compressed.byteLength);
  const hdr = new DataView(out.buffer);
  hdr.setUint32(0, compressed.byteLength, true);
  hdr.setUint32(4, uncompressed.byteLength, true);
  out.set(compressed, 8);
  return out;
}
