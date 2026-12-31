// Measures real frames during one build, flow and three idle seconds, in headless Chrome.
import { serve } from './serve.mjs';
import { launch } from './browser.mjs';

const server = await serve();
const browser = await launch();
const views = [
  ['desktop 1280x720', { width: 1280, height: 720 }, '16x16', 1],
  ['phone 390x844@3, CPU 4x slower', { width: 390, height: 844, dpr: 3, touch: true }, '10x16', 4],
];
try {
  for (const [name, view, size, slow] of views) {
    const page = await browser.page(view);
    await page.call('Emulation.setCPUThrottlingRate', { rate: slow });
    await page.goto(`http://127.0.0.1:${server.address().port}/?seed=BELL&size=${size}&lang=en`);
    await page.until('!!window.nosferatown?.state.plan');
    const result = await page.evaluate(`new Promise((done) => {
      const { state } = nosferatown;
      const parts = { build: [], flow: [], idle: [] };
      const start = performance.now();
      let last = start;
      const tick = (now) => {
        const t = nosferatown.clock.t;
        parts[t < state.plan.builtAt ? 'build' : t < state.plan.end ? 'flow' : 'idle'].push(now - last);
        last = now;
        if (t < state.plan.end + 3000 && now - start < 40000) requestAnimationFrame(tick); else done(parts);
      };
      requestAnimationFrame((now) => { last = now; requestAnimationFrame(tick); });
    })`);
    for (const [part, list] of Object.entries(result)) {
      if (!list.length) { console.log(name, part, 'no frames'); continue; }
      const sorted = [...list].sort((a, b) => a - b);
      const mean = list.reduce((a, b) => a + b, 0) / list.length;
      console.log(`${name} | ${part}: ${(1000 / mean).toFixed(1)} fps, p95 ${sorted[Math.floor(list.length * 0.95)].toFixed(1)} ms, worst ${sorted.at(-1).toFixed(1)} ms, ${list.length} frames`);
    }
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
