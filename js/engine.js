// Thin wrapper over the Blood WASM module. Works in a worker and in Node.
// The module returns numbers only; this file gives them shapes, never words.

export const EDIT = { rebuild: 0, canal: 1, house: 2, park: 3, tower: 4 };
export const REFUSAL = { 1: 'cathedral', 2: 'canal', 3: 'access', 4: 'room' };
export const LOG = { narrow: 0, decide: 1, open: 2 };
export const ENTRY_WORDS = 5;
export const SIZES = { '16x16': [16, 16], '10x16': [10, 16] };

const MAX_CELLS = 256;
const LOG_WORDS = MAX_CELLS * 96 * ENTRY_WORDS;

export async function loadEngine(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const x = instance.exports;
  x.__wasm_call_ctors?.();
  const alloc = (n) => {
    const p = x.blood_alloc(n, 16) >>> 0;
    if (!p) throw new Error('out of memory');
    return p;
  };
  const cellsAt = alloc(MAX_CELLS);
  const locksAt = alloc(MAX_CELLS);
  const distAt = alloc(MAX_CELLS);
  const infoAt = alloc(16);
  const textAt = alloc(256);
  const logAt = alloc(LOG_WORDS * 4);
  // Views are taken after every call because memory may have grown.
  const u8 = (p, n) => new Uint8Array(x.memory.buffer, p, n);
  const u32 = (p, n) => new Uint32Array(x.memory.buffer, p, n);

  const tilesAt = alloc(1024);
  const count = x.nt_tiles(tilesAt, 1024);
  const raw = u8(tilesAt, count * 8).slice();
  const variants = Array.from({ length: count }, (_, i) => ({
    base: raw[i * 8],
    turn: raw[i * 8 + 1],
    kind: raw[i * 8 + 2],
    weight: raw[i * 8 + 3],
    side: [...raw.subarray(i * 8 + 4, i * 8 + 8)],
  }));

  const collect = (seed, w, h) => {
    const n = w * h;
    const [entries, attempts, backtracks, fallback] = u32(infoAt, 4);
    const cells = u8(cellsAt, n).slice();
    const locks = u8(locksAt, n).slice();
    const log = u32(logAt, entries * ENTRY_WORDS).slice();
    const far = x.nt_flow(w, h, cellsAt, n, distAt, n);
    const dist = u8(distAt, n).slice();
    return { seed, w, h, cells, locks, log, dist, far, attempts, backtracks, fallback: fallback === 1 };
  };

  return {
    variants,
    hash(text) {
      const bytes = new TextEncoder().encode(text).subarray(0, 256);
      u8(textAt, 256).set(bytes);
      return x.nt_hash(textAt, bytes.length) >>> 0;
    },
    generate(seed, w, h) {
      const n = w * h;
      const code = x.nt_generate(seed, w, h, cellsAt, n, locksAt, n, logAt, LOG_WORDS, infoAt, 4);
      if (code !== 0) throw new Error(`generate failed: ${code}`);
      return collect(seed, w, h);
    },
    // Returns { code } when refused, or the changed town with code 0.
    edit(town, index, what, cell) {
      const { seed, w, h } = town;
      const n = w * h;
      u8(cellsAt, n).set(town.cells);
      u8(locksAt, n).set(town.locks);
      const code = x.nt_edit(seed, index, w, h, what, cell, cellsAt, n, locksAt, n, logAt, LOG_WORDS, infoAt, 4);
      return code === 0 ? { code, ...collect(seed, w, h) } : { code };
    },
    validate(town) {
      const n = town.w * town.h;
      u8(cellsAt, n).set(town.cells);
      return x.nt_validate(town.w, town.h, cellsAt, n) >>> 0;
    },
  };
}
