// Runs the engine off the main thread.
import { loadEngine } from './engine.js';

const ready = fetch(new URL('../nosferatown.wasm', import.meta.url))
  .then((r) => { if (!r.ok) throw new Error(`wasm: ${r.status}`); return r.arrayBuffer(); })
  .then(loadEngine);

const jobs = {
  tiles: (engine) => ({ variants: engine.variants }),
  // Builds a town and replays the edits a link carried. Refused edits are dropped.
  town(engine, { seed, w, h, edits }) {
    const start = performance.now();
    const first = engine.generate(engine.hash(seed), w, h);
    let town = first;
    const kept = [];
    for (const e of edits) {
      const next = engine.edit(town, kept.length, e.what, e.cell);
      if (next.code === 0) { town = next; kept.push(e); }
    }
    return { town: { ...town, log: first.log }, edits: kept, ms: performance.now() - start };
  },
  edit(engine, { town, index, what, cell }) {
    const next = engine.edit(town, index, what, cell);
    return next.code === 0 ? { code: 0, town: next } : { code: next.code };
  },
};

self.onmessage = async ({ data }) => {
  try {
    const engine = await ready;
    self.postMessage({ id: data.id, result: jobs[data.job](engine, data) });
  } catch (error) {
    self.postMessage({ id: data.id, error: String(error) });
  }
};
