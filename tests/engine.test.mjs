// The shipped WASM, judged by rules written a second time in JS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { loadEngine, SIZES, EDIT } from '../js/engine.js';
import { KIND, SOCKET, TILE_KEYS } from '../js/tiles.js';

const wasm = await readFile(new URL('../nosferatown.wasm', import.meta.url));
const engine = await loadEngine(wasm);
const { variants } = engine;
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

function check(town) {
  const { w, h, cells } = town;
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? null : variants[cells[y * w + x]]);
  const near = (c, d) => {
    const [x, y] = [(c % w) + DIRS[d][0], Math.floor(c / w) + DIRS[d][1]];
    return x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x;
  };
  let cathedral = -1;
  for (let c = 0; c < w * h; c++) {
    const v = variants[cells[c]];
    if (v.kind === KIND.cathedral) { assert.equal(cathedral, -1, 'second cathedral'); cathedral = c; }
    for (let d = 0; d < 4; d++) {
      const o = at((c % w) + DIRS[d][0], Math.floor(c / w) + DIRS[d][1]);
      if (o) assert.equal(v.side[d], o.side[(d + 2) % 4], `edge mismatch at ${c}`);
      else assert.ok(v.side[d] <= SOCKET.garden, `path runs off the board at ${c}`);
    }
  }
  assert.notEqual(cathedral, -1, 'no cathedral');
  const canals = new Set([cathedral]);
  for (const c of canals) for (let d = 0; d < 4; d++) if (variants[cells[c]].side[d] === SOCKET.canal) canals.add(near(c, d));
  canals.delete(cathedral);
  const streets = new Set();
  for (const c of canals) for (let d = 0; d < 4; d++) { const n = near(c, d); if (n >= 0 && variants[cells[n]].kind === KIND.street) streets.add(n); }
  for (const c of streets) for (let d = 0; d < 4; d++) {
    const n = near(c, d);
    if (variants[cells[c]].side[d] === SOCKET.street && variants[cells[n]].kind === KIND.street) streets.add(n);
  }
  for (let c = 0; c < w * h; c++) {
    const { kind } = variants[cells[c]];
    if (kind === KIND.canal) assert.ok(canals.has(c), `loose canal at ${c}`);
    if (kind === KIND.house || kind === KIND.tower) {
      assert.ok([0, 1, 2, 3].some((d) => canals.has(near(c, d)) || streets.has(near(c, d))), `unreachable building at ${c}`);
      assert.ok(town.dist[c] < 255, `building without blood at ${c}`);
    }
  }
}

const hash = (bytes) => bytes.reduce((h, b) => Math.imul(h ^ b, 0x01000193) >>> 0, 0x811c9dc5);

test('the module imports nothing and stays small', () => {
  assert.deepEqual(WebAssembly.Module.imports(new WebAssembly.Module(wasm)), []);
  assert.ok(gzipSync(wasm, { level: 9 }).length < 60 * 1024);
});

test('there are at least 24 base tiles and each has a name', () => {
  const bases = new Set(variants.map((v) => v.base));
  assert.ok(bases.size >= 24);
  assert.equal(bases.size, TILE_KEYS.length);
});

for (const [name, [w, h]] of Object.entries(SIZES)) {
  test(`1000 ${name} towns obey the rules, use every tile and rarely fall back`, () => {
    const seen = new Array(TILE_KEYS.length).fill(0);
    let fallback = 0;
    for (let seed = 0; seed < 1000; seed++) {
      const town = engine.generate(seed, w, h);
      check(town);
      if (town.fallback) fallback++;
      for (const v of town.cells) seen[variants[v].base]++;
    }
    assert.ok(fallback <= 10, `${fallback} fallbacks`);
    seen.forEach((n, b) => {
      assert.ok(n > 0, `${TILE_KEYS[b]} never appears`);
      assert.ok(n < 1000 * w * h * 0.15, `${TILE_KEYS[b]} dominates`);
    });
  });
}

test('edits keep every rule and replay to the same town', () => {
  const play = (seed) => {
    let town = engine.generate(seed, 16, 16);
    let index = 0;
    for (let k = 0; k < 25; k++) {
      const what = (seed + k * 3) % 5;
      const cell = (seed * 31 + k * 71) % 256;
      const next = engine.edit(town, index, what, cell);
      if (next.code !== 0) continue;
      town = next;
      index++;
      check(town);
      if (what === EDIT.canal) assert.equal(variants[town.cells[cell]].kind, KIND.canal);
    }
    return town;
  };
  for (let seed = 0; seed < 20; seed++) {
    const [a, b] = [play(seed), play(seed)];
    assert.deepEqual(a.cells, b.cells);
    assert.deepEqual(a.log, b.log);
  }
});

test('the last options in the log are the town', () => {
  const town = engine.generate(engine.hash('FOG'), 16, 16);
  const last = new Map();
  for (let i = 0; i < town.log.length; i += 5) last.set(town.log[i] & 0xffff, [...town.log.slice(i + 1, i + 5)]);
  assert.equal(last.size, 256);
  for (const [cell, words] of last) {
    const v = town.cells[cell];
    assert.deepEqual(words, [0, 1, 2, 3].map((i) => (i === v >> 5 ? (1 << (v & 31)) >>> 0 : 0)));
  }
});

// These numbers must never change by accident: shared links depend on them.
test('known seeds still give the known towns', async () => {
  const pinned = JSON.parse(await readFile(new URL('./pinned.json', import.meta.url), 'utf8'));
  for (const { seed, size, cells } of pinned) {
    const [w, h] = SIZES[size];
    assert.equal(hash(engine.generate(engine.hash(seed), w, h).cells), cells, `${seed} ${size}`);
  }
});

if (process.env.PIN) {
  const { writeFile } = await import('node:fs/promises');
  const rows = [];
  for (const seed of ['FOG', 'A7QK', 'BELL', 'NIGHT']) for (const [size, [w, h]] of Object.entries(SIZES)) {
    rows.push({ seed, size, cells: hash(engine.generate(engine.hash(seed), w, h).cells) });
  }
  await writeFile(new URL('./pinned.json', import.meta.url), `${JSON.stringify(rows, null, 2)}\n`);
}
