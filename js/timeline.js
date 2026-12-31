// Turns an engine log into a schedule. Everything on screen is a pure function of this schedule
// and one clock, so pausing, stepping, speeding up and recording need no extra state.
import { ENTRY_WORDS, LOG } from './engine.js';

export const BUILD_MS = 6000;
export const BELL_MS = 500;
export const FLOW_MS = 4000;
const DISSOLVE_MS = 420;
const RIPPLE_MS = 26; // per tile of distance

function options(log, at, count) {
  const out = [];
  for (let v = 0; v < count; v++) if ((log[at + 1 + (v >> 5)] >>> (v & 31)) & 1) out.push(v);
  return out;
}

// `town` is the finished town. `from` is the town it replaces, or null for a fresh build.
export function schedule(town, variantCount, from = null) {
  const n = town.w * town.h;
  const { log } = town;
  const open = new Array(n).fill(false);
  const steps = Array.from({ length: n }, () => []);
  const land = new Float64Array(n).fill(-1);
  const decisions = [];

  let decided = 0;
  for (let i = 0; i < log.length; i += ENTRY_WORDS) if (log[i] >>> 16 === LOG.decide) decided++;
  const start = from ? DISSOLVE_MS : 350;
  const span = from ? Math.min(1500, 260 + decided * 70) : BUILD_MS - start;

  let at = start;
  let source = -1;
  let k = 0;
  for (let i = 0; i < log.length; i += ENTRY_WORDS) {
    const cell = log[i] & 0xffff;
    const what = log[i] >>> 16;
    const left = options(log, i, variantCount);
    if (what === LOG.open) {
      open[cell] = true;
      steps[cell].push({ t: 0, left });
      continue;
    }
    if (what === LOG.decide) {
      k++;
      at = start + (span * k) / decided;
      source = cell;
      decisions.push(at);
    }
    open[cell] = true;
    const near = Math.abs((cell % town.w) - (source % town.w)) + Math.abs(Math.floor(cell / town.w) - Math.floor(source / town.w));
    const t = Math.min(at + near * RIPPLE_MS, start + span);
    steps[cell].push({ t, left });
    if (left.length === 1 && land[cell] < 0) land[cell] = t;
  }
  // A town restored by undo, or edited through a link, has cells the log does not mention.
  for (let c = 0; c < n; c++) {
    if (from && from.cells[c] !== town.cells[c] && !open[c]) { open[c] = true; }
    if (open[c] && land[c] < 0) land[c] = start + span * (0.3 + 0.7 * ((c * 37) % 97) / 97);
    if (!from) open[c] = true;
  }

  const builtAt = start + span;
  const wake = from ? builtAt + 150 : builtAt + BELL_MS;
  // Blood arrives in order of distance, at one steady pace.
  const arrive = new Float64Array(n).fill(Infinity);
  const pace = FLOW_MS / Math.max(1, town.far + 1);
  let first = 0;
  if (from) {
    first = Infinity;
    for (let c = 0; c < n; c++) if (changed(c) && town.dist[c] < 255) first = Math.min(first, town.dist[c]);
  }
  function changed(c) { return open[c] || from.dist[c] !== town.dist[c]; }
  let end = wake;
  for (let c = 0; c < n; c++) {
    if (town.dist[c] === 255) continue;
    if (from && !changed(c)) { arrive[c] = -1e6; continue; }
    arrive[c] = wake + (town.dist[c] - first) * pace;
    end = Math.max(end, arrive[c] + pace);
  }
  return { town, from, open, steps, land, decisions, builtAt, wake, arrive, pace, end, dissolve: from ? DISSOLVE_MS : 0 };
}

// The options a cell still has at time t, or null once it has landed.
export function optionsAt(plan, cell, t) {
  if (t >= plan.land[cell]) return null;
  const list = plan.steps[cell];
  let now = list[0] ?? null;
  for (const s of list) { if (s.t <= t) now = s; else break; }
  return now;
}
