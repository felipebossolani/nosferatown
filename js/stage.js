// Draws a scheduled town at a given moment: sky, ground, blood, shadows, standing tiles, weather.
import { Kit, mix, random, RISE } from './iso.js';
import { ground, standing, blood, HEIGHTS, BOWLS } from './art.js';
import { KIND, SOCKET } from './tiles.js';
import { optionsAt } from './timeline.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOut = (t) => 1 - (1 - t) ** 3;
const settle = (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const LAND_MS = 260;

function sheet(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

export class Stage {
  constructor(canvas, variants, { calm = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.variants = variants;
    this.calm = calm;
    this.showOptions = false;
    this.cursor = -1;
    this.shake = { cell: -1, at: -1e9 };
    this.zoom = 1;
    this.pan = [0, 0];
    this.plan = null;
    this.ghosts = new Map();
    this.sprites = new Map();
    this.paddings = { top: 0, bottom: 0, side: 0 };
    this.fogSheet = fogTexture();
    this.puff = puffTexture();
  }

  setPlan(plan, seed) {
    const sameBoard = this.plan && this.plan.town.w === plan.town.w && this.plan.town.h === plan.town.h && this.seed === seed;
    this.plan = plan;
    this.seed = seed;
    if (!sameBoard) this.sprites.clear();
    if (!sameBoard && this.width) this.layout();
    this.reset();
  }

  reset() {
    this.paintedGround = null;
    this.bakedAt = null;
    this.last = -1;
  }

  resize(width, height, dpr, paddings = {}) {
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.paddings = { top: 0, bottom: 0, side: 0, ...paddings };
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.sky = null;
    if (this.plan) this.layout();
  }

  setCamera(zoom, pan) {
    this.zoom = clamp(zoom, 1, 3);
    const reach = [(this.zoom - 1) * this.width * 0.5, (this.zoom - 1) * this.height * 0.5];
    this.pan = [clamp(pan[0], -reach[0], reach[0]), clamp(pan[1], -reach[1], reach[1])];
    this.layout();
  }

  // Finds the largest tile that fits, then drops every bitmap made for the old size.
  layout() {
    const { w, h } = this.plan.town;
    const { top, bottom, side } = this.paddings;
    const across = (w + h) / 2;
    const portrait = this.height > this.width;
    this.pitch = portrait ? 0.7 : 0.56;
    const room = this.height - top - bottom;
    const head = 1.1; // the tallest roofs at the back
    const fit = Math.min((this.width - side * 2) / across, room / (across * this.pitch + head));
    const tw = Math.max(8, Math.floor(fit * this.zoom * this.dpr * 2) / 2);
    const changed = tw !== this.tw;
    this.tw = tw;
    this.th = tw * this.pitch;
    const tall = across * this.th + head * tw;
    this.ox = (this.width / 2 + this.pan[0]) * this.dpr - ((w - h) * tw) / 4;
    const midY = (top + room / 2) * this.dpr;
    this.oy = midY - tall / 2 + head * tw + this.pan[1] * this.dpr;
    if (changed) {
      this.ghosts.clear();
      this.sprites.clear();
    }
    this.reset();
  }

  screen(x, y, z = 0) {
    return [((x - y) * this.tw) / 2 + this.ox, ((x + y) * this.th) / 2 - z * this.tw * RISE + this.oy];
  }

  // The cell under a point in CSS pixels, or -1. Standing tiles win over the ground behind them.
  pickCell(px, py, now) {
    const { w, h, cells } = this.plan.town;
    const x = px * this.dpr;
    const y = py * this.dpr;
    for (let c = w * h - 1; c >= 0; c--) {
      if (now < this.plan.land[c]) continue;
      const tall = HEIGHTS[this.variants[cells[c]].base];
      if (tall < 0.9) continue;
      const [sx, sy] = this.screen((c % w) + 0.5, Math.floor(c / w) + 0.5);
      if (Math.abs(x - sx) < this.tw * 0.24 && y < sy + this.th * 0.2 && y > sy - tall * this.tw * 0.62) return c;
    }
    const a = (x - this.ox) / this.tw;
    const b = (y - this.oy) / this.th;
    const cx = Math.floor(a + b);
    const cy = Math.floor(b - a);
    return cx >= 0 && cy >= 0 && cx < w && cy < h ? cy * w + cx : -1;
  }

  // Rotation used for drawing. Tiles that look the same to the engine from every side still
  // have a front, which turns towards the canal or street that feeds them.
  turnOf(town, cell) {
    const v = this.variants[town.cells[cell]];
    if (v.kind !== KIND.house && v.kind !== KIND.tower) return v.turn;
    if (new Set(v.side).size > 1) return v.turn;
    let best = 0;
    let low = 256;
    for (const d of [2, 1, 3, 0]) {
      const x = (cell % town.w) + DIRS[d][0];
      const y = Math.floor(cell / town.w) + DIRS[d][1];
      if (x < 0 || y < 0 || x >= town.w || y >= town.h) continue;
      const near = y * town.w + x;
      const k = this.variants[town.cells[near]].kind;
      if ((k === KIND.canal || k === KIND.street) && town.dist[near] < low) { low = town.dist[near]; best = d; }
    }
    return (best + 2) % 4;
  }

  sprite(town, cell) {
    const v = this.variants[town.cells[cell]];
    const turn = this.turnOf(town, cell);
    const key = `${cell}:${town.cells[cell]}:${turn}`;
    let s = this.sprites.get(key);
    if (s) return s;
    const tall = HEIGHTS[v.base];
    s = { body: null, glow: null, smoke: [], key };
    this.sprites.set(key, s);
    if (!tall) return s;
    const w = this.tw * (v.kind === KIND.cathedral ? 2.6 : 1.7);
    const h = tall * this.tw * 0.9 + this.th * 1.6;
    s.dx = -w / 2;
    s.dy = -(tall * this.tw * 0.9 + this.th * 0.1);
    for (const mode of ['body', 'glow']) {
      const c = sheet(w, h);
      const ctx = c.getContext('2d');
      ctx.translate(-s.dx, -s.dy);
      const kit = new Kit(ctx, this.tw, this.pitch, { turn, seed: mix(this.seed, cell * 131 + v.base), mode });
      standing(kit, v.base);
      s[mode] = c;
      if (mode === 'body') s.smoke = kit.smoke;
    }
    return s;
  }

  ghost(variant) {
    let g = this.ghosts.get(variant);
    if (g) return g;
    const v = this.variants[variant];
    const tall = Math.max(0.3, HEIGHTS[v.base]);
    const w = this.tw * 1.4;
    const h = tall * this.tw * 0.9 + this.th * 1.2;
    g = sheet(w, h);
    const ctx = g.getContext('2d');
    g.dx = -w / 2;
    g.dy = -(tall * this.tw * 0.9 + this.th * 0.1);
    ctx.translate(-g.dx, -g.dy);
    const kit = new Kit(ctx, this.tw, this.pitch, { turn: v.turn, seed: 7 + variant });
    ground(kit, v.base, v.side);
    standing(new Kit(ctx, this.tw, this.pitch, { turn: v.turn, seed: 7 + variant }), v.base);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(104,132,204,0.55)';
    ctx.fillRect(g.dx, g.dy, w, h);
    this.ghosts.set(variant, g);
    return g;
  }

  // ---- cached layers ----

  paintSky() {
    const c = sheet(this.canvas.width, this.canvas.height);
    const ctx = c.getContext('2d');
    const { width: W, height: H } = c;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0a0d24');
    g.addColorStop(0.32, '#182046');
    g.addColorStop(0.62, '#2c3868');
    g.addColorStop(1, '#141a38');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const rand = random(41);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(214,224,255,${0.15 + rand() * 0.5})`;
      const s = (0.5 + rand() * 1.1) * this.dpr;
      ctx.fillRect(rand() * W, rand() * H * 0.42, s, s);
    }
    const portrait = H > W;
    const r = Math.min(W, H) * (portrait ? 0.15 : 0.105);
    const mx = W * (portrait ? 0.74 : 0.8);
    const my = H * (portrait ? 0.2 : 0.19);
    const halo = ctx.createRadialGradient(mx, my, r * 0.8, mx, my, r * 7);
    // Falls off smoothly so the halo has no visible rim.
    for (let i = 0; i <= 10; i++) halo.addColorStop(i / 10, `rgba(178,198,255,${(0.32 * (1 - i / 10) ** 2.4).toFixed(4)})`);
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);
    const moon = ctx.createRadialGradient(mx - r * 0.35, my - r * 0.3, r * 0.1, mx, my, r);
    moon.addColorStop(0, '#f3f3ff');
    moon.addColorStop(1, '#b9c6ee');
    ctx.fillStyle = moon;
    ctx.beginPath();
    ctx.arc(mx, my, r, 0, 7);
    ctx.fill();
    ctx.save();
    ctx.clip();
    for (const [a, b, q] of [[-0.34, -0.3, 0.42], [0.3, 0.1, 0.5], [-0.1, 0.55, 0.36], [0.45, -0.5, 0.26], [-0.62, 0.2, 0.24]]) {
      const sea = ctx.createRadialGradient(mx + a * r, my + b * r, 0, mx + a * r, my + b * r, q * r);
      sea.addColorStop(0, 'rgba(118,136,194,0.36)');
      sea.addColorStop(0.6, 'rgba(118,136,194,0.22)');
      sea.addColorStop(1, 'rgba(118,136,194,0)');
      ctx.fillStyle = sea;
      ctx.fillRect(mx - r, my - r, r * 2, r * 2);
    }
    ctx.restore();
    // Far hills with a few lonely spires.
    for (const [base, amp, tone, seed] of [[0.5, 0.1, '#1d2650', 3], [0.6, 0.12, '#182046', 9]]) {
      const hills = random(seed);
      ctx.beginPath();
      ctx.moveTo(0, H);
      let x = -20;
      ctx.lineTo(x, H * base);
      while (x < W + 40) {
        const step = W * (0.03 + hills() * 0.06);
        const y = H * (base - hills() * amp * 0.6);
        if (hills() < 0.24) {
          const s = H * 0.012;
          const top = y - H * (0.05 + hills() * 0.06);
          ctx.lineTo(x + step * 0.4, y);
          ctx.lineTo(x + step * 0.4 + s, top + s * 2);
          ctx.lineTo(x + step * 0.4 + s * 1.4, top);
          ctx.lineTo(x + step * 0.4 + s * 1.8, top + s * 2);
          ctx.lineTo(x + step * 0.4 + s * 2.8, y);
        }
        x += step;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fillStyle = tone;
      ctx.fill();
    }
    const mist = ctx.createLinearGradient(0, H * 0.38, 0, H);
    mist.addColorStop(0, 'rgba(92,112,176,0)');
    mist.addColorStop(0.45, 'rgba(92,112,176,0.42)');
    mist.addColorStop(1, 'rgba(30,38,78,0.7)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, 0, W, H);
    this.sky = c;
  }

  paintPlot(ctx) {
    const { w, h } = this.plan.town;
    const deep = 0.62;
    const quad = (pts, fill) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };
    const m = 0.18;
    const rock = (tone0, y) => {
      const g = ctx.createLinearGradient(0, y, 0, y + deep * this.tw + (h * this.th) / 2);
      g.addColorStop(0, tone0);
      g.addColorStop(1, '#10152e');
      return g;
    };
    const [lx, ly] = this.screen(-m, h + m);
    const [bx, by] = this.screen(w + m, h + m);
    const [rx, ry] = this.screen(w + m, -m);
    const rand = random(5);
    const jag = (x0, y0, x1, y1) => {
      const out = [];
      for (let i = 0; i <= 26; i++) {
        const t = i / 26;
        // Thin at the side corners, deep under the front one, like a rock torn from the ground.
        const under = 0.12 + 1.5 * (y1 > y0 ? t : 1 - t) ** 0.8;
        out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + deep * this.tw * under * (0.75 + rand() * 0.4)]);
      }
      return out;
    };
    quad([[lx, ly], [bx, by], ...jag(lx, ly, bx, by).reverse()], rock('#3a4570', ly));
    quad([[bx, by], [rx, ry], ...jag(bx, by, rx, ry).reverse()], rock('#262f55', ry));
    quad([this.screen(-m, -m), [rx, ry], [bx, by], [lx, ly]], '#3d4873');
    quad([this.screen(0, 0), this.screen(w, 0), this.screen(w, h), this.screen(0, h)], '#1a2141');
    ctx.lineWidth = Math.max(1, this.tw * 0.01);
    ctx.strokeStyle = 'rgba(120,142,206,0.13)';
    ctx.beginPath();
    for (let x = 0; x <= w; x++) { ctx.moveTo(...this.screen(x, 0)); ctx.lineTo(...this.screen(x, h)); }
    for (let y = 0; y <= h; y++) { ctx.moveTo(...this.screen(0, y)); ctx.lineTo(...this.screen(w, y)); }
    ctx.stroke();
  }

  kitAt(ctx, town, cell, mode = 'body') {
    const v = this.variants[town.cells[cell]];
    const [x, y] = this.screen(cell % town.w, Math.floor(cell / town.w));
    ctx.save();
    ctx.translate(x, y);
    return new Kit(ctx, this.tw, this.pitch, { turn: this.turnOf(town, cell), seed: mix(this.seed, cell * 131 + v.base), mode });
  }

  paintGround(town, cell) {
    const v = this.variants[town.cells[cell]];
    const kit = this.kitAt(this.groundCtx, town, cell);
    ground(kit, v.base, v.side);
    this.groundCtx.restore();
    if (!HEIGHTS[v.base]) return;
    const shadow = this.kitAt(this.shadowCtx, town, cell, 'shadow');
    standing(shadow, v.base);
    this.shadowCtx.restore();
  }

  // Which town a cell shows at time t: the old one until it dissolves, nothing, or the new one.
  shown(c, t) {
    const { plan } = this;
    if (!plan.open[c] || t >= plan.land[c]) return plan.town;
    return plan.from && t < plan.dissolve * 0.6 ? plan.from : null;
  }

  syncGround(t) {
    const { plan } = this;
    const n = plan.town.w * plan.town.h;
    const { width, height } = this.canvas;
    if (!this.groundLayer || this.groundLayer.width !== width || this.groundLayer.height !== height) {
      this.groundLayer = sheet(width, height);
      this.shadowLayer = sheet(width, height);
      this.bloodLayer = sheet(width, height);
      this.groundCtx = this.groundLayer.getContext('2d');
      this.shadowCtx = this.shadowLayer.getContext('2d');
      this.bloodCtx = this.bloodLayer.getContext('2d');
      this.paintedGround = null;
    }
    const want = Array.from({ length: n }, (_, c) => this.shown(c, t));
    const stale = !this.paintedGround || this.paintedGround.some((was, c) => was && was !== want[c]);
    if (stale) {
      this.groundCtx.clearRect(0, 0, width, height);
      this.shadowCtx.clearRect(0, 0, width, height);
      this.bloodCtx.clearRect(0, 0, width, height);
      this.paintPlot(this.groundCtx);
      this.paintedGround = new Array(n).fill(null);
      this.fullBlood = new Set();
      this.bakedAt = null;
    }
    for (let c = 0; c < n; c++) {
      if (want[c] && !this.paintedGround[c]) {
        this.paintGround(want[c], c);
        this.paintedGround[c] = want[c];
      }
    }
  }

  // ---- blood ----

  wet(c, t) {
    const from = this.plan.from;
    const town = this.shown(c, t);
    if (from && town === from) return from.dist[c] < 255 ? 1 : 0;
    return clamp((t - this.plan.arrive[c]) / this.plan.pace);
  }

  paintBlood(ctx, t) {
    const { town, from } = this.plan;
    const n = town.w * town.h;
    for (let c = 0; c < n; c++) {
      const now = this.shown(c, t);
      if (!now) continue;
      const v = this.variants[now.cells[c]];
      if (v.kind !== KIND.canal && v.kind !== KIND.cathedral) continue;
      if (this.fullBlood.has(c)) continue;
      const f = now === from ? 1 : this.wet(c, t);
      if (f <= 0) continue;
      const reach = [0, 0, 0, 0];
      const inward = [false, false, false, false];
      for (let d = 0; d < 4; d++) {
        if (v.side[d] !== SOCKET.canal) continue;
        const near = c + DIRS[d][0] + DIRS[d][1] * town.w;
        inward[d] = v.kind === KIND.canal && now.dist[near] < now.dist[c];
        reach[d] = inward[d] ? clamp(f / 0.4) : clamp((f - 0.6) / 0.4);
      }
      const middle = v.kind === KIND.cathedral ? 1 : clamp((f - 0.4) / 0.2);
      const target = f >= 1 ? this.bloodCtx : ctx;
      const kit = this.kitAt(target, now, c);
      blood(kit, v.side, reach, inward, middle);
      target.restore();
      if (f >= 1) this.fullBlood.add(c);
    }
  }

  // Slow streaks of light that travel with the current.
  glints(ctx, t, wall) {
    if (this.calm) return;
    const { town } = this.plan;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1, this.tw * 0.026);
    for (let c = 0; c < town.w * town.h; c++) {
      if (this.shown(c, t) !== town || this.wet(c, t) < 1) continue;
      const v = this.variants[town.cells[c]];
      if (v.kind !== KIND.canal) continue;
      const phase = ((wall / 1500 - town.dist[c] * 0.37 + (c % 5) * 0.13) % 1 + 1) % 1;
      const ins = [];
      const outs = [];
      for (let d = 0; d < 4; d++) {
        if (v.side[d] !== SOCKET.canal) continue;
        const near = c + DIRS[d][0] + DIRS[d][1] * town.w;
        (town.dist[near] < town.dist[c] ? ins : outs).push(d);
      }
      const x = (c % town.w) + 0.5;
      const y = Math.floor(c / town.w) + 0.5;
      const shift = ((c * 7) % 5 - 2) * 0.035;
      const path = phase < 0.5 ? ins[0] : outs[c % Math.max(1, outs.length)];
      if (path === undefined) continue;
      const [dx, dy] = DIRS[path];
      const q = phase < 0.5 ? 0.5 - phase : phase - 0.5;
      const p0 = this.screen(x + dx * q + dy * shift, y + dy * q + dx * shift, -0.07);
      const p1 = this.screen(x + dx * Math.max(0, q - 0.12) + dy * shift, y + dy * Math.max(0, q - 0.12) + dx * shift, -0.07);
      ctx.strokeStyle = `rgba(255,120,128,${0.55 * Math.sin(phase * Math.PI)})`;
      ctx.beginPath();
      ctx.moveTo(...p0);
      ctx.lineTo(...p1);
      ctx.stroke();
    }
  }

  fountain(ctx, t, wall) {
    const { plan } = this;
    const c = plan.town.cells.findIndex((v) => this.variants[v].kind === KIND.cathedral);
    const on = plan.from ? 1 : clamp((t - plan.wake) / 260);
    if (on <= 0) return;
    const x = c % plan.town.w;
    const y = Math.floor(c / plan.town.w);
    for (const [u, v] of BOWLS) {
      const [bx, by] = this.screen(x + u, y + v, 0.27);
      const s = this.tw;
      ctx.fillStyle = '#c21029';
      ctx.beginPath();
      ctx.ellipse(bx, by, s * 0.075, this.th * 0.075, 0, 0, 7);
      ctx.fill();
      ctx.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const a = -1 + i * 0.5;
        const rise = s * (0.2 + 0.03 * Math.sin((this.calm ? 0 : wall) / 170 + i * 1.9)) * on;
        ctx.strokeStyle = i % 2 ? '#e0324a' : '#b80d25';
        ctx.lineWidth = Math.max(1, s * 0.022);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx + a * s * 0.07, by - rise * 1.6, bx + a * s * 0.13, by + s * 0.12 * on);
        ctx.stroke();
      }
    }
  }

  // ---- standing layer ----

  drawStanding(ctx, t) {
    const { plan } = this;
    const { w, h } = plan.town;
    for (let sum = 0; sum < w + h - 1; sum++) {
      for (let x = Math.max(0, sum - h + 1); x <= Math.min(sum, w - 1); x++) {
        this.drawCell(ctx, (sum - x) * w + x, t);
      }
    }
  }

  drawCell(ctx, c, t) {
    const { plan } = this;
    const { w } = plan.town;
    const [x, y] = this.screen(c % w, Math.floor(c / w));
    const town = this.shown(c, t);
    if (!town) { this.drawGhost(ctx, c, x, y, t); return; }
    const s = this.sprite(town, c);
    if (!s.body) return;
    let dy = 0;
    let alpha = 1;
    if (town === plan.from && plan.open[c]) alpha = 1 - clamp(t / (plan.dissolve * 0.6));
    else if (plan.open[c]) {
      const age = (t - plan.land[c]) / LAND_MS;
      if (age < 1) {
        alpha = this.calm ? clamp(age) : clamp(age * 4);
        if (!this.calm) dy = -(1 - settle(clamp(age))) * this.tw * 0.55;
      }
    }
    if (c === this.shake.cell && !this.calm) {
      const k = (performance.now() - this.shake.at) / 420;
      if (k < 1) ctx.translate(Math.sin(k * 26) * (1 - k) * this.tw * 0.08, 0);
    }
    ctx.globalAlpha = alpha;
    ctx.drawImage(s.body, x + s.dx, y + s.dy + dy);
    const light = this.lit(c, town, t);
    if (light > 0) {
      ctx.globalAlpha = alpha * light;
      ctx.drawImage(s.glow, x + s.dx, y + s.dy + dy);
    }
    ctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  lit(c, town, t) {
    const { plan } = this;
    if (town === plan.from) return plan.from.dist[c] < 255 ? 1 : 0;
    if (town.dist[c] === 255) return 0;
    const v = this.variants[town.cells[c]];
    const start = v.kind === KIND.cathedral ? (plan.from ? -1e6 : plan.wake) : plan.arrive[c];
    return easeOut(clamp((t - start) / 420));
  }

  drawGhost(ctx, c, x, y, t) {
    const now = optionsAt(this.plan, c, t);
    if (!now || !now.left.length) return;
    const count = now.left.length;
    const fresh = clamp(1 - (t - now.t) / 320);
    if (!this.calm) {
      const beat = Math.floor(t / 130 + (c * 7) % 5 * 0.2);
      const g = this.ghost(now.left[mix(c, beat) % count]);
      ctx.globalAlpha = 0.1 + 0.42 * (1 - Math.min(1, count / 60));
      ctx.drawImage(g, x + g.dx, y + g.dy);
    }
    if (fresh > 0 && now.t > 0) {
      ctx.globalAlpha = fresh * 0.3;
      this.diamond(ctx, c);
      ctx.fillStyle = '#9db8ff';
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  diamond(ctx, c, m = 0) {
    const x = c % this.plan.town.w;
    const y = Math.floor(c / this.plan.town.w);
    ctx.beginPath();
    ctx.moveTo(...this.screen(x + m, y + m));
    ctx.lineTo(...this.screen(x + 1 - m, y + m));
    ctx.lineTo(...this.screen(x + 1 - m, y + 1 - m));
    ctx.lineTo(...this.screen(x + m, y + 1 - m));
    ctx.closePath();
  }

  drawCounts(ctx, t) {
    const { plan } = this;
    const n = plan.town.w * plan.town.h;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.max(9 * this.dpr, this.tw * 0.27)}px "Alegreya Sans", sans-serif`;
    for (let c = 0; c < n; c++) {
      if (this.shown(c, t)) continue;
      const now = optionsAt(plan, c, t);
      if (!now) continue;
      const count = now.left.length;
      const [x, y] = this.screen((c % plan.town.w) + 0.5, Math.floor(c / plan.town.w) + 0.5);
      ctx.fillStyle = 'rgba(8,11,28,0.62)';
      ctx.beginPath();
      ctx.ellipse(x, y, this.tw * 0.27, this.th * 0.34, 0, 0, 7);
      ctx.fill();
      ctx.fillStyle = count < 8 ? '#ffd980' : count < 30 ? '#dfe6ff' : '#93a4d8';
      ctx.fillText(count, x, y);
    }
  }

  // ---- weather ----

  fog(ctx, t, amount) {
    if (amount <= 0) return;
    const { width: W, height: H } = this.canvas;
    const drift = this.calm ? 0 : t;
    ctx.globalAlpha = amount * 0.55;
    for (const [speed, top, tall, stretch] of [[0.011, 0.06, 0.8, 1.7], [-0.017, 0.34, 0.75, 2.2]]) {
      // Whole pixels only: a fractional edge would show as a line where the copies meet.
      const w = Math.round(W * stretch);
      const x = Math.round((((drift * speed * this.dpr) % w) + w) % w);
      ctx.drawImage(this.fogSheet, x - w, H * top, w, H * tall);
      ctx.drawImage(this.fogSheet, x, H * top, w, H * tall);
    }
    ctx.globalAlpha = 1;
  }

  smoke(ctx, t, wall) {
    if (this.calm) return;
    const { town } = this.plan;
    for (let c = 0; c < town.w * town.h; c++) {
      if (mix(c, this.seed) % 3 || this.shown(c, t) !== town || t < this.plan.arrive[c] + 500) continue;
      const s = this.sprite(town, c);
      if (!s.smoke.length) continue;
      const [x, y] = this.screen(c % town.w, Math.floor(c / town.w));
      const [px, py] = s.smoke[0];
      for (let i = 0; i < 4; i++) {
        const k = (wall / 3600 + i / 4 + (c % 7) / 7) % 1;
        ctx.globalAlpha = 0.5 * Math.sin(k * Math.PI);
        const r = this.tw * (0.07 + k * 0.17);
        ctx.drawImage(this.puff, x + px + (k * 0.32 + Math.sin(k * 5 + c) * 0.05) * this.tw - r, y + py - k * this.tw * 0.72 - r, r * 2, r * 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  bats(ctx, t, wall) {
    if (this.calm || (!this.plan.from && t < this.plan.wake)) return;
    const { town } = this.plan;
    const [cx, cy] = this.screen(town.w / 2, town.h / 2, 2.6);
    const seen = this.plan.from ? 1 : clamp((t - this.plan.wake) / 1500);
    ctx.fillStyle = '#080a1a';
    for (let i = 0; i < 9; i++) {
      const a = wall / (2700 + i * 310) + i * 2.1;
      const x = cx + Math.cos(a) * this.tw * (2.2 + (i % 4) * 1.15);
      const y = cy + Math.sin(a * 1.3 + i) * this.tw * (0.55 + (i % 3) * 0.3) - (i % 3) * this.tw * 0.35;
      const s = this.tw * (0.12 + (i % 3) * 0.03);
      const flap = Math.sin(wall / 75 + i * 1.7) * 0.6;
      ctx.globalAlpha = 0.9 * seen;
      ctx.beginPath();
      ctx.moveTo(x, y - s * 0.22);
      ctx.quadraticCurveTo(x + s * 0.5, y - s * (0.5 + flap), x + s * 1.25, y - s * flap);
      ctx.quadraticCurveTo(x + s * 0.8, y + s * (0.02 - flap * 0.3), x + s * 0.5, y + s * 0.18);
      ctx.quadraticCurveTo(x + s * 0.25, y + s * 0.05, x, y + s * 0.36);
      ctx.quadraticCurveTo(x - s * 0.25, y + s * 0.05, x - s * 0.5, y + s * 0.18);
      ctx.quadraticCurveTo(x - s * 0.8, y + s * (0.02 - flap * 0.3), x - s * 1.25, y - s * flap);
      ctx.quadraticCurveTo(x - s * 0.5, y - s * (0.5 + flap), x, y - s * 0.22);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ---- one frame ----

  render(t, wall = t) {
    if (!this.plan || !this.width) return;
    if (!this.sky) this.paintSky();
    if (t < this.last) this.reset();
    this.last = t;
    const { ctx, plan } = this;
    const { width: W, height: H } = this.canvas;
    this.syncGround(t);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.sky, 0, 0);
    ctx.drawImage(this.groundLayer, 0, 0);

    const quiet = t > plan.end + 600 && performance.now() - this.shake.at > 500;
    // Partial cells go straight to the screen; full ones are kept.
    this.paintBlood(ctx, t);
    ctx.drawImage(this.bloodLayer, 0, 0);
    this.glints(ctx, t, wall);
    ctx.globalAlpha = 0.42;
    ctx.drawImage(this.shadowLayer, 0, 0);
    ctx.globalAlpha = 1;
    this.landingLight(ctx, t);
    this.drawCursor(ctx);

    if (quiet) {
      if (this.bakedAt === null) {
        if (!this.standingLayer || this.standingLayer.width !== W || this.standingLayer.height !== H) this.standingLayer = sheet(W, H);
        const b = this.standingLayer.getContext('2d');
        b.clearRect(0, 0, W, H);
        this.drawStanding(b, t);
        this.bakedAt = t;
      }
      ctx.drawImage(this.standingLayer, 0, 0);
    } else {
      this.bakedAt = null;
      this.drawStanding(ctx, t);
    }
    this.fountain(ctx, t, wall);
    this.smoke(ctx, t, wall);
    this.bats(ctx, t, wall);
    const built = plan.from ? 1 : clamp(t / plan.builtAt);
    this.fog(ctx, wall, 0.2 + 0.75 * (1 - built) ** 1.5);
    if (this.showOptions && t < plan.builtAt) this.drawCounts(ctx, t);
  }

  landingLight(ctx, t) {
    const { plan } = this;
    for (let c = 0; c < plan.land.length; c++) {
      const age = (t - plan.land[c]) / 420;
      if (!plan.open[c] || age < 0 || age > 1) continue;
      ctx.globalAlpha = 0.34 * (1 - age);
      this.diamond(ctx, c);
      ctx.fillStyle = '#c4d3ff';
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawCursor(ctx) {
    if (this.cursor < 0) return;
    this.diamond(ctx, this.cursor, 0.03);
    ctx.strokeStyle = '#ffe2a0';
    ctx.lineWidth = Math.max(1.5, this.tw * 0.035);
    ctx.stroke();
  }
}

function puffTexture() {
  const c = sheet(64, 64);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(178,190,228,0.8)');
  g.addColorStop(1, 'rgba(178,190,228,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return c;
}

function fogTexture() {
  const W = 512;
  const H = 256;
  const c = sheet(W, H);
  const ctx = c.getContext('2d');
  const rand = random(77);
  for (let i = 0; i < 70; i++) {
    const x = rand() * W;
    const r = 26 + rand() * 62;
    const y = r + rand() * (H - 2 * r);
    // Drawn twice so the texture repeats without a seam.
    for (const dx of [-W, 0, W]) {
      const g = ctx.createRadialGradient(x + dx, y, 0, x + dx, y, r);
      g.addColorStop(0, 'rgba(158,176,226,0.36)');
      g.addColorStop(1, 'rgba(158,176,226,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x + dx - r, y - r, r * 2, r * 2);
    }
  }
  return c;
}
