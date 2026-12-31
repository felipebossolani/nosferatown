// Prints towns as text, for tuning the tile set. Usage: node tools/map.mjs <size> <seed>...
import { readFile } from 'node:fs/promises';
import { loadEngine, SIZES } from '../js/engine.js';

const [size = '16x16', ...seeds] = process.argv.slice(2);
const engine = await loadEngine(await readFile(new URL('../nosferatown.wasm', import.meta.url)));
const CANAL = ' ╵╶└╷│┌├╴┘─┴┐┤┬┼';
const GLYPH = ['✚', '', '·', 'h', 'T', '"', ','];
for (const word of seeds) {
  const [w, h] = SIZES[size];
  const town = engine.generate(engine.hash(word), w, h);
  console.log(`\n${word} ${size} distance ${town.far}`);
  for (let y = 0; y < h; y++) {
    console.log([...town.cells.slice(y * w, y * w + w)].map((v) => {
      const { kind, side } = engine.variants[v];
      return kind === 1 ? CANAL[side.reduce((m, s, d) => m | (s === 4 ? 1 << d : 0), 0)] : GLYPH[kind];
    }).join(' '));
  }
}
