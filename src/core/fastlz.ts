/**
 * FastLZ Level 1 & Level 2 decompressor + Level 1 compressor.
 * Used by Noita for `mod_settings.bin` (8-byte LE header: [compressedLen, uncompressedLen] + FastLZ stream).
 */

export function fastlzDecompress(src: Uint8Array, expectedLength?: number): Uint8Array {
  if (src.length === 0) return new Uint8Array(0);
  const level = (src[0] >> 5) + 1;
  const out: number[] = expectedLength ? new Array<number>() : [];
  let ip = 0;
  const n = src.length;
  let ctrl = src[ip++] & 31;

  while (true) {
    let ref = out.length;
    if (ctrl >= 32) {
      let len = (ctrl >> 5) - 1;
      let ofs = (ctrl & 31) << 8;
      if (level === 1) {
        if (len === 6) {
          if (ip >= n) throw new Error('FastLZ level 1 truncated length byte');
          len += src[ip++];
        }
        if (ip >= n) throw new Error('FastLZ level 1 truncated offset byte');
        ofs += src[ip++];
        ref -= ofs + 1;
        len += 3;
      } else {
        if (len === 6) {
          let code: number;
          do {
            if (ip >= n) throw new Error('FastLZ level 2 truncated length byte');
            code = src[ip++];
            len += code;
          } while (code === 255);
        }
        if (ip >= n) throw new Error('FastLZ level 2 truncated offset byte');
        const code = src[ip++];
        ofs += code;
        if (code === 255 && (ctrl & 31) === 31) {
          if (ip + 1 >= n) throw new Error('FastLZ level 2 truncated far offset');
          ofs = (src[ip] << 8) | src[ip + 1];
          ip += 2;
          ofs += 8191;
        }
        ref -= ofs;
        len += 3;
      }
      if (ref < 0) {
        throw new Error(`FastLZ invalid back-reference: ref=${ref}, out=${out.length}`);
      }
      for (let i = 0; i < len; i++) {
        out.push(out[ref++]);
      }
    } else {
      const litLen = ctrl + 1;
      if (ip + litLen > n) {
        throw new Error(`FastLZ literal out of bounds: ip=${ip}, litLen=${litLen}, n=${n}`);
      }
      for (let i = 0; i < litLen; i++) {
        out.push(src[ip++]);
      }
    }
    if (ip >= n) break;
    ctrl = src[ip++];
  }

  const result = new Uint8Array(out);
  if (expectedLength !== undefined && result.length !== expectedLength) {
    throw new Error(
      `FastLZ length mismatch: got ${result.length} bytes, expected ${expectedLength}`,
    );
  }
  return result;
}

const HASH_LOG = 13;
const HASH_SIZE = 1 << HASH_LOG;
const MAX_DISTANCE = 8191;
const MAX_LEN = 264; // 255 + 9

function hash3(data: Uint8Array, pos: number): number {
  const v = data[pos] | (data[pos + 1] << 8) | (data[pos + 2] << 16);
  return ((v * 2654435761) >>> (32 - HASH_LOG)) & (HASH_SIZE - 1);
}

/**
 * FastLZ Level 1 compressor producing valid streams accepted by Noita's native FastLZ decoder.
 */
export function fastlzCompressLevel1(input: Uint8Array): Uint8Array {
  const n = input.length;
  if (n === 0) return new Uint8Array(0);

  const out: number[] = [];
  if (n < 4) {
    out.push(n - 1);
    for (let i = 0; i < n; i++) out.push(input[i]);
    return new Uint8Array(out);
  }

  const htab = new Int32Array(HASH_SIZE);
  htab.fill(-1);

  const ipBound = n - 2;
  const ipLimit = n - 12;
  let ip = 0;
  let copyStart = 0;

  const flushLiterals = (end: number) => {
    let pos = copyStart;
    while (pos < end) {
      const chunk = Math.min(32, end - pos);
      out.push(chunk - 1);
      for (let i = 0; i < chunk; i++) out.push(input[pos + i]);
      pos += chunk;
    }
  };

  while (ip < ipLimit) {
    const h = hash3(input, ip);
    const ref = htab[h];
    htab[h] = ip;
    const distance = ref >= 0 ? ip - ref : 0;

    if (
      ref >= 0 &&
      distance > 0 &&
      distance <= MAX_DISTANCE &&
      input[ref] === input[ip] &&
      input[ref + 1] === input[ip + 1] &&
      input[ref + 2] === input[ip + 2]
    ) {
      let matchLen = 3;
      const maxHere = Math.min(MAX_LEN, ipBound - ip);
      while (matchLen < maxHere && input[ref + matchLen] === input[ip + matchLen]) {
        matchLen++;
      }

      if (copyStart < ip) {
        flushLiterals(ip);
      }

      const ofs = distance - 1;
      const lenMinus3 = matchLen - 3;
      if (lenMinus3 < 6) {
        out.push(((lenMinus3 + 1) << 5) | (ofs >> 8));
        out.push(ofs & 255);
      } else {
        out.push((7 << 5) | (ofs >> 8));
        out.push(lenMinus3 - 6);
        out.push(ofs & 255);
      }

      // Update hash table for skipped positions (first 2 bytes of match)
      if (ip + 1 < ipLimit) htab[hash3(input, ip + 1)] = ip + 1;
      if (ip + 2 < ipLimit) htab[hash3(input, ip + 2)] = ip + 2;

      ip += matchLen;
      copyStart = ip;
    } else {
      ip++;
    }
  }

  if (copyStart < n) {
    flushLiterals(n);
  }

  return new Uint8Array(out);
}
