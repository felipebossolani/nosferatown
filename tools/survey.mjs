// Survey of many seeds: restarts, fallbacks, timing and how often each base tile appears.
// Usage: node tools/survey.mjs [seeds]
import { readFile } from 'node:fs/promises';
import { loadEngine, SIZES } from '../js/engine.js';
import { TILE_KEYS } from '../js/tiles.js';

const seeds = Number(process.argv[2] ?? 1000);
const engine = await loadEngine(await readFile(new URL('../nosferatown.wasm', import.meta.url)));

for (const [name, [w, h]] of Object.entries(SIZES)) {
  const tiles = new Array(TILE_KEYS.length).fill(0);
  const towns = new Array(TILE_KEYS.length).fill(0);
  const kinds = new Array(7).fill(0);
  const times = [];
  const fars = [];
  let restarted = 0, fallback = 0, backtracked = 0, steps = 0, broken = 0, longest = 0;
  for (let s = 0; s < seeds; s++) {
    const start = performance.now();
    const town = engine.generate(s, w, h);
    times.push(performance.now() - start);
    if (engine.validate(town) !== 0) broken++;
    if (town.fallback) fallback++;
    else if (town.attempts > 1) restarted++;
    if (town.backtracks) backtracked++;
    steps += town.backtracks;
    longest = Math.max(longest, town.log.length / 5);
    fars.push(town.far);
    const seen = new Set();
    for (const v of town.cells) {
      tiles[engine.variants[v].base]++;
      kinds[engine.variants[v].kind]++;
      seen.add(engine.variants[v].base);
    }
    for (const b of seen) towns[b]++;
  }
  times.sort((a, b) => a - b);
  fars.sort((a, b) => a - b);
  const at = (list, q) => list[Math.floor((list.length - 1) * q)];
  const pct = (a, b) => `${((100 * a) / b).toFixed(1)}%`;
  console.log(`\n${name}, ${seeds} seeds`);
  console.log(`  broken ${broken} | restarted ${restarted} | fallback ${fallback} | with backtracking ${backtracked} (${steps} steps)`);
  console.log(`  ms: median ${at(times, 0.5).toFixed(1)}, p95 ${at(times, 0.95).toFixed(1)}, max ${at(times, 1).toFixed(1)} | longest log ${longest}`);
  console.log(`  blood distance: median ${at(fars, 0.5)}, min ${at(fars, 0)}, max ${at(fars, 1)}`);
  console.log('  kinds (cathedral canal street house tower park yard):', kinds.map((k) => pct(k, seeds * w * h)).join(' '));
  for (const [i, key] of TILE_KEYS.entries()) {
    console.log(`  ${key.padEnd(16)} ${pct(tiles[i], seeds * w * h).padStart(6)} of cells  in ${pct(towns[i], seeds).padStart(6)} of towns`);
  }
}
