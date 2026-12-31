// Wires the engine worker, the stage and the interface together.
import { EDIT, REFUSAL, SIZES } from './engine.js';
import { TILE_KEYS } from './tiles.js';
import { schedule } from './timeline.js';
import { Stage } from './stage.js';
import { Sound } from './sound.js';
import { initialLang, lang, t, useLang } from './i18n.js';
import { makeLink, randomSeed, readLink, unpackEdits } from './link.js';
import { townImage } from './share.js';

const $ = (q) => document.querySelector(q);
const UNDO_LIMIT = 20;
const SPEEDS = [1, 2, 4, 0.5];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const link = readLink(location.search);

const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
const waiting = new Map();
let calls = 0;
worker.onmessage = ({ data }) => {
  const { done, fail } = waiting.get(data.id);
  waiting.delete(data.id);
  if (data.error) fail(new Error(data.error)); else done(data.result);
};
worker.onerror = () => { for (const { fail } of waiting.values()) fail(new Error('worker')); };
const ask = (job, data = {}) => new Promise((done, fail) => {
  waiting.set(++calls, { done, fail });
  worker.postMessage({ id: calls, job, ...data });
});

const sound = new Sound();
let stage;
let variants;
const state = { seed: '', size: '16x16', town: null, plan: null, firstLog: null, edits: [], history: [], busy: false, tool: 'rebuild' };
const clock = { t: 0, playing: true, speed: 1, stopAt: Infinity, before: 0 };
let message = null;
let messageTimer = 0;

// ---- messages ----

function say(key, values = {}, { quiet = false } = {}) {
  message = { key, values };
  const el = $('#status');
  el.textContent = t(key, translated(values));
  el.classList.toggle('show', !quiet);
  clearTimeout(messageTimer);
  if (!quiet) messageTimer = setTimeout(() => el.classList.remove('show'), 2600);
}
const translated = (values) => (values.tileKey ? { ...values, tile: t(`tile.${values.tileKey}`) } : values);

// ---- the town ----

function boardForScreen() { return innerWidth < 700 && innerHeight > innerWidth ? '10x16' : '16x16'; }

function show(plan) {
  state.plan = plan;
  state.town = plan.town;
  clock.t = 0;
  clock.stopAt = Infinity;
  clock.playing = true;
  stage.setPlan(plan, plan.town.seed);
  refresh();
}

// The full build again. An edited town replays its first build and lands on what it is now.
const wholeBuild = () => schedule({ ...state.town, log: state.firstLog }, variants.length);

async function openTown(seed, size, packed = '') {
  state.busy = true;
  try {
    const [w, h] = SIZES[size];
    const { town, edits, ms } = await ask('town', { seed, w, h, edits: unpackEdits(packed, w * h) });
    Object.assign(state, { seed, size, edits, history: [], firstLog: town.log });
    document.body.dataset.computeMs = ms.toFixed(2);
    stage.zoom = 1;
    stage.pan = [0, 0];
    stage.cursor = -1;
    show(schedule(town, variants.length));
    say('status.building', {}, { quiet: true });
    keepLink();
  } finally {
    state.busy = false;
  }
}

function currentLink() {
  return makeLink(location.origin + location.pathname, { seed: state.seed, size: state.size, edits: state.edits, lang: lang() });
}

function keepLink() {
  if (link.record) return;
  history.replaceState(null, '', currentLink().url);
}

async function editCell(cell) {
  if (state.busy || cell < 0) return;
  state.busy = true;
  try {
    if (clock.t < state.plan.end) clock.t = state.plan.end;
    const what = EDIT[state.tool];
    const before = state.town;
    const answer = await ask('edit', { town: before, index: state.edits.length, what, cell });
    if (answer.code !== 0) {
      stage.shake = { cell, at: performance.now() };
      say(`refuse.${REFUSAL[answer.code] ?? 'room'}`);
      return;
    }
    state.history.push({ town: before, edits: state.edits });
    if (state.history.length > UNDO_LIMIT) state.history.shift();
    state.edits = [...state.edits, { what, cell }];
    show(schedule(answer.town, variants.length, before));
    say('status.changed', { tileKey: TILE_KEYS[variants[answer.town.cells[cell]].base] });
    keepLink();
  } finally {
    state.busy = false;
  }
}

function undo() {
  if (state.busy) return;
  const last = state.history.pop();
  if (!last) { say('refuse.undo'); return; }
  const from = state.town;
  state.edits = last.edits;
  show(schedule({ ...last.town, log: new Uint32Array() }, variants.length, from));
  say('status.undone');
  keepLink();
}

// ---- interface ----

const icon = (button, name) => button.querySelector('use').setAttribute('href', `#i-${name}`);
function label(button, key, values) {
  const text = t(key, values);
  button.setAttribute('aria-label', text);
  button.title = text;
}

// `ended` keeps the play button honest: pause while running, play while paused, replay at the end.
let ended = false;
function refresh() {
  ended = state.plan ? clock.t >= state.plan.end : false;
  const pause = $('#pause');
  const mode = ended ? 'replay' : clock.playing ? 'pause' : 'play';
  icon(pause, mode);
  label(pause, `play.${mode}`);
  $('#step').disabled = ended;
  $('#undo').disabled = state.history.length === 0;
  $('#speed').textContent = `${clock.speed === 0.5 ? '½' : clock.speed}×`;
  label($('#speed'), 'play.speed', { n: clock.speed });
  label($('#sound'), sound.on ? 'play.sound_off' : 'play.sound_on');
  $('#seed').textContent = state.seed;
  for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', b.dataset.lang === lang());
  if (message) $('#status').textContent = t(message.key, translated(message.values));
}

function resize() {
  const small = innerWidth <= 860;
  const medium = innerWidth <= 1080;
  const paddings = link.record ? { top: 24, bottom: 24, side: 8 }
    : small ? { top: innerHeight > 700 ? 150 : 92, bottom: 176, side: 6 } : { top: 30, bottom: medium ? 110 : 40, side: 16 };
  // Three device pixels per point is more than the eye needs and a lot for a phone to fill.
  stage.resize(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, 2), paddings);
}

function wire() {
  for (const b of document.querySelectorAll('[data-tool]')) {
    b.onclick = () => {
      state.tool = b.dataset.tool;
      for (const o of document.querySelectorAll('[data-tool]')) o.setAttribute('aria-pressed', o === b);
    };
  }
  for (const b of document.querySelectorAll('[data-lang]')) {
    b.onclick = async () => { await useLang(b.dataset.lang, { save: true }); refresh(); keepLink(); };
  }
  $('#new').onclick = () => { if (!state.busy) openTown(randomSeed(), state.size).catch(broken); };
  $('#undo').onclick = undo;
  $('#pause').onclick = () => {
    if (ended) { show(wholeBuild()); return; }
    clock.playing = !clock.playing;
    clock.stopAt = Infinity;
    refresh();
  };
  $('#step').onclick = () => {
    const { decisions, builtAt, end } = state.plan;
    const next = decisions.find((d) => d > clock.t + 1);
    clock.stopAt = next ?? (clock.t < builtAt ? builtAt : Math.min(end, clock.t + state.plan.pace));
    clock.playing = true;
    refresh();
  };
  $('#speed').onclick = () => { clock.speed = SPEEDS[(SPEEDS.indexOf(clock.speed) + 1) % SPEEDS.length]; refresh(); };
  $('#options').onclick = () => {
    stage.showOptions = !stage.showOptions;
    $('#options').setAttribute('aria-pressed', stage.showOptions);
    if (stage.showOptions && clock.t >= state.plan.builtAt) say('status.options_idle');
  };
  $('#sound').onclick = async () => {
    const on = await sound.toggle();
    $('#sound').setAttribute('aria-pressed', on);
    icon($('#sound'), on ? 'sound' : 'mute');
    refresh();
  };
  $('#about').onclick = () => $('#about-panel').showModal();
  $('#share').onclick = openShare;
  for (const d of document.querySelectorAll('dialog')) {
    d.querySelector('.close').onclick = () => d.close();
    d.onclick = (e) => { if (e.target === d) d.close(); };
  }
  addEventListener('resize', resize);
  calm.addEventListener('change', () => { stage.calm = calm.matches; });
  wirePointer();
  wireKeys();
}

// ---- touch, mouse and keyboard on the board ----

function wirePointer() {
  const canvas = $('#town');
  const active = new Map();
  let gesture = null;
  const middle = () => {
    const p = [...active.values()];
    return [(p[0][0] + p.at(-1)[0]) / 2, (p[0][1] + p.at(-1)[1]) / 2];
  };
  const spread = () => { const p = [...active.values()]; return p.length < 2 ? 1 : Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]); };
  const begin = () => { gesture = { at: middle(), size: spread(), moved: gesture?.moved ?? false, k: 1, dx: 0, dy: 0 }; };
  // While fingers move, the canvas is only transformed; the town is redrawn sharp at the end.
  const commit = () => {
    canvas.style.transform = '';
    const { k, dx, dy, at } = gesture;
    if (k === 1 && !dx && !dy) return;
    zoomAt(k, at, dx, dy);
  };
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    if (gesture) commit();
    active.set(e.pointerId, [e.clientX, e.clientY]);
    begin();
  };
  canvas.onpointermove = (e) => {
    if (!active.has(e.pointerId)) return;
    active.set(e.pointerId, [e.clientX, e.clientY]);
    const now = middle();
    const dx = now[0] - gesture.at[0];
    const dy = now[1] - gesture.at[1];
    if (Math.hypot(dx, dy) > 9 || active.size > 1) gesture.moved = true;
    if (!gesture.moved || (active.size < 2 && stage.zoom === 1)) return;
    const k = active.size > 1 ? Math.min(3 / stage.zoom, Math.max(1 / stage.zoom, spread() / gesture.size)) : 1;
    Object.assign(gesture, { k, dx, dy });
    canvas.style.transformOrigin = `${gesture.at[0]}px ${gesture.at[1]}px`;
    canvas.style.transform = `translate(${dx}px, ${dy}px) scale(${k})`;
  };
  const end = (e) => {
    if (!active.has(e.pointerId)) return;
    commit();
    const tap = active.size === 1 && !gesture.moved && e.type === 'pointerup';
    active.delete(e.pointerId);
    if (active.size) begin(); else gesture = null;
    if (tap && state.plan) {
      stage.cursor = -1;
      editCell(stage.pickCell(e.clientX, e.clientY, clock.t)).catch(broken);
    }
  };
  canvas.onpointerup = end;
  canvas.onpointercancel = end;
  let wheel = 0;
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    clearTimeout(wheel);
    wheel = setTimeout(() => zoomAt(e.deltaY < 0 ? 1.35 : 1 / 1.35, [e.clientX, e.clientY], 0, 0), 30);
  }, { passive: false });
}

function zoomAt(k, [fx, fy], dx, dy) {
  const zoom = Math.min(3, Math.max(1, stage.zoom * k));
  const real = zoom / stage.zoom;
  const { top, bottom } = stage.paddings;
  const base = [stage.width / 2, top + (stage.height - top - bottom) / 2];
  const pan = [0, 1].map((i) => {
    const f = [fx, fy][i];
    return f + real * (base[i] + stage.pan[i] - f) + [dx, dy][i] - base[i];
  });
  stage.setCamera(zoom, zoom === 1 ? [0, 0] : pan);
}

function wireKeys() {
  const canvas = $('#town');
  const moves = { ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0] };
  canvas.onkeydown = (e) => {
    if (!state.town) return;
    const { w, h, cells } = state.town;
    if (moves[e.key]) {
      e.preventDefault();
      const c = stage.cursor < 0 ? Math.floor(h / 2) * w + Math.floor(w / 2) : stage.cursor;
      const x = Math.min(w - 1, Math.max(0, (c % w) + moves[e.key][0]));
      const y = Math.min(h - 1, Math.max(0, Math.floor(c / w) + moves[e.key][1]));
      stage.cursor = y * w + x;
      message = null;
      $('#status').textContent = t(`tile.${TILE_KEYS[variants[cells[stage.cursor]].base]}`);
      $('#status').classList.add('show');
    } else if ((e.key === 'Enter' || e.key === ' ') && stage.cursor >= 0) {
      e.preventDefault();
      editCell(stage.cursor).catch(broken);
    }
  };
  canvas.onblur = () => { stage.cursor = -1; $('#status').classList.remove('show'); };
  addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undo(); }
  });
}

// ---- sharing ----

const share = { shape: 'wide', blob: null };

async function preview() {
  const shape = share.shape;
  for (const b of document.querySelectorAll('[data-shape]')) b.setAttribute('aria-pressed', b.dataset.shape === shape);
  share.blob = null;
  $('#send').disabled = true;
  const plan = wholeBuild();
  const blob = await townImage(shape, variants, plan, state.town.seed, state.seed);
  if (shape !== share.shape) return;
  share.blob = blob;
  const img = $('#preview');
  URL.revokeObjectURL(img.src);
  img.src = URL.createObjectURL(blob);
  img.alt = t('share.alt', { seed: state.seed });
  $('#send').disabled = false;
}

const imageFile = () => new File([share.blob], `nosferatown-${state.seed}-${share.shape}.png`, { type: 'image/png' });
const canSendFiles = () => {
  try { return navigator.canShare?.({ files: [new File([new Uint8Array(1)], 'a.png', { type: 'image/png' })] }) ?? false; } catch { return false; }
};

function openShare() {
  if (!state.town) return;
  $('#share-status').textContent = '';
  $('#share-note').hidden = currentLink().complete;
  $('#send').textContent = t(canSendFiles() ? 'share.send' : 'share.save');
  $('#share-panel').showModal();
  preview().catch(broken);
}

async function copyText() {
  try {
    await navigator.clipboard.writeText(`${t('share.text', { seed: state.seed })}\n${currentLink().url}`);
    return true;
  } catch { return false; }
}

function wireShare() {
  for (const b of document.querySelectorAll('[data-shape]')) b.onclick = () => { share.shape = b.dataset.shape; preview().catch(broken); };
  $('#copy').onclick = async () => { $('#share-status').textContent = t(await copyText() ? 'share.copied' : 'share.failed'); };
  $('#send').onclick = async () => {
    const file = imageFile();
    if (canSendFiles()) {
      try {
        await navigator.share({ files: [file], text: t('share.text', { seed: state.seed }), url: currentLink().url });
        return;
      } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    $('#share-status').textContent = t(await copyText() ? 'share.saved' : 'share.failed');
  };
}

// ---- the loop ----

function hear(before, now) {
  if (!sound.on || before >= now) return;
  const { land, builtAt, wake, end, open, from } = state.plan;
  for (let c = 0; c < land.length; c++) if (open[c] && land[c] > before && land[c] <= now) { sound.stone(); break; }
  if (!from && before < builtAt && now >= builtAt) sound.bell();
  if (now >= wake && now < end) sound.startFlow(); else sound.stopFlow();
}

function frame(wall) {
  // A long pause between frames (a hidden tab) must not skip the show.
  const dt = Math.min(64, wall - (clock.before || wall));
  clock.before = wall;
  if (state.plan) {
    const was = clock.t;
    if (clock.playing) clock.t += dt * clock.speed;
    if (clock.t >= clock.stopAt) { clock.t = clock.stopAt; clock.stopAt = Infinity; clock.playing = false; refresh(); }
    hear(was, clock.t);
    const { wake, end, from } = state.plan;
    if (was < wake && clock.t >= wake && !from) say('status.flowing', {}, { quiet: true });
    if (was < end && clock.t >= end) {
      if (!from) say('status.done', { seed: state.seed }, { quiet: true });
      refresh();
    }
    stage.render(clock.t, wall);
  }
  requestAnimationFrame(frame);
}

function broken(error) {
  console.error(error);
  message = { key: 'error.load', values: {} };
  $('#status').textContent = t('error.load');
  $('#status').classList.add('show');
}

async function start() {
  await useLang(initialLang());
  if (link.record) {
    document.body.classList.add('record');
    $('#signature').hidden = false;
  }
  ({ variants } = await ask('tiles'));
  stage = new Stage($('#town'), variants, { calm: calm.matches });
  resize();
  wire();
  wireShare();
  await openTown(link.seed || randomSeed(), link.size ?? boardForScreen(), link.edits);
  requestAnimationFrame(frame);
}

// For tests and recordings: read the state, or jump the clock to a moment.
window.nosferatown = {
  state, clock,
  get stage() { return stage; },
  seek(ms) { clock.t = ms; clock.playing = false; },
};

start().catch(broken);
