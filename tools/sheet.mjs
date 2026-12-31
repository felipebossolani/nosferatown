// Contact sheet of many seeds, for judging the art. Usage: node tools/sheet.mjs <name> [size] [cols] [seed...]
import { mkdir } from 'node:fs/promises';
import { serve } from './serve.mjs';
import { launch } from './browser.mjs';

const [name, size = '16x16', cols = '4', ...given] = process.argv.slice(2);
const seeds = given.length ? given : ['FOG', 'A7QK', 'BELL', 'NIGHT', 'CROW', 'WOLF', 'IVY', 'TOMB', 'DUSK', 'VEIL', 'ROOK', 'MIST', 'OWL7', 'GRIM', 'LACE', 'MOTH', 'K3RT', 'PALE', 'ZINC', 'HUSH'];
const [w, h] = size === '16x16' ? [640, 400] : [390, 420];
await mkdir(new URL('../shots/', import.meta.url), { recursive: true });
const server = await serve();
const browser = await launch();
try {
  const page = await browser.page({ width: w * cols, height: h * Math.ceil(seeds.length / cols) });
  await page.goto(`http://127.0.0.1:${server.address().port}/?seed=FOG&lang=en&record=1`);
  await page.until('!!window.nosferatown?.state.plan');
  const facts = await page.evaluate(`(async () => {
    const { Stage } = await import('./js/stage.js');
    const { schedule } = await import('./js/timeline.js');
    const { loadEngine, SIZES } = await import('./js/engine.js');
    const engine = await loadEngine(await (await fetch('nosferatown.wasm')).arrayBuffer());
    const grid = document.createElement('div');
    grid.style.cssText = 'position:fixed;inset:0;z-index:9;display:grid;grid-template-columns:repeat(${cols},${w}px)';
    document.body.append(grid);
    const facts = [];
    for (const word of ${JSON.stringify(seeds)}) {
      const town = engine.generate(engine.hash(word), ...SIZES['${size}']);
      const canvas = document.createElement('canvas');
      const stage = new Stage(canvas, engine.variants);
      const plan = schedule(town, engine.variants.length);
      stage.setPlan(plan, town.seed);
      stage.resize(${w}, ${h}, 1, { top: 10, bottom: 14, side: 6 });
      stage.render(plan.end + 5000);
      const box = document.createElement('div');
      box.style.cssText = 'position:relative;height:${h}px';
      const tag = document.createElement('b');
      tag.textContent = word;
      tag.style.cssText = 'position:absolute;left:8px;top:4px;color:#ffd980';
      box.append(canvas, tag);
      grid.append(box);
      facts.push(word + ' ' + town.far);
    }
    return facts;
  })()`);
  await page.shot(new URL(`../shots/${name}.png`, import.meta.url).pathname);
  console.log(facts.join(' | '));
} finally {
  await browser.close();
  server.close();
}
