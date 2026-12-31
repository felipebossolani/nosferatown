// A small isometric drawing kit. Tiles are described in their own unrotated space, where the
// front faces south; the kit turns the geometry and lights every face from one fixed direction,
// so a rotated tile is drawn again instead of spun.
//
// Modes: 'body' paints the tile, 'glow' paints only its lit windows (solid shapes in front erase
// them), 'shadow' paints the ground shadow.

const LIGHT = { left: 1.1, right: 0.58, top: 1.25 };
const INK = 'rgba(7,9,22,0.62)';
const SHADOW = [0.62, -0.1];
export const RISE = 0.8; // screen height of one tile width

export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function mix(a, b) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  return (h ^ (h >>> 13)) >>> 0;
}

const cache = new Map();
export function shade(hex, f, alpha = 1) {
  const key = `${hex}|${f.toFixed(3)}|${alpha}`;
  let out = cache.get(key);
  if (!out) {
    const n = parseInt(hex.slice(1), 16);
    // Darker tones lean blue, as moonlight does.
    const cool = f < 1 ? 1 + (1 - f) * 0.22 : 1;
    const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v, i) =>
      Math.min(255, Math.round(v * f * (i === 2 ? cool : 1))));
    out = `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
    cache.set(key, out);
  }
  return out;
}

function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const out = [];
    for (const q of list) {
      while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop();
      out.push(q);
    }
    out.pop();
    return out;
  };
  return [...half(p), ...half(p.reverse())];
}

export class Kit {
  constructor(ctx, tw, pitch, { turn = 0, seed = 1, mode = 'body' } = {}) {
    this.ctx = ctx;
    this.tw = tw;
    this.th = tw * pitch;
    this.turn = turn;
    this.mode = mode;
    this.rand = random(seed);
    this.lean = 0;
    this.grow = 1; // the cathedral is drawn larger than life
    this.smoke = [];
    this.lamps = [];
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
  }

  pick(list) { return list[Math.floor(this.rand() * list.length)]; }
  between(a, b) { return a + (b - a) * this.rand(); }

  // Tile space to screen, after rotation has been applied to x and y.
  at(x, y, z = 0) {
    if (this.grow !== 1) {
      x = 0.5 + (x - 0.5) * this.grow;
      y = 0.5 + (y - 0.5) * this.grow;
      z *= this.grow;
    }
    return [((x - y) / 2 + this.lean * z) * this.tw, ((x + y) * this.th) / 2 - z * this.tw * RISE];
  }

  spin(u, v) {
    for (let k = 0; k < this.turn; k++) [u, v] = [1 - v, u];
    return [u, v];
  }

  rect(u0, v0, u1, v1) {
    const [a, b] = this.spin(u0, v0);
    const [c, d] = this.spin(u1, v1);
    return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)];
  }

  // Which way a tile-space direction (0 north .. 3 west) faces after rotation.
  facing(d) { return (d + this.turn) % 4; }

  path(points) {
    const { ctx } = this;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  }

  poly(points, fill, ink = true) {
    if (this.mode === 'shadow') return;
    const { ctx } = this;
    this.path(points);
    if (this.mode === 'glow') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000';
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      return;
    }
    ctx.fillStyle = fill;
    ctx.fill();
    if (ink) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(0.6, this.tw * 0.012);
      ctx.stroke();
    }
  }

  line(points, color, width = 0.012) {
    if (this.mode !== 'body') return;
    const { ctx } = this;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(0.5, this.tw * width);
    ctx.stroke();
  }

  cast(points, height) {
    if (this.mode !== 'shadow') return;
    const all = [];
    for (const [x, y] of points) {
      all.push(this.at(x, y), this.at(x + SHADOW[0] * height, y + SHADOW[1] * height));
    }
    this.path(hull(all));
    this.ctx.fillStyle = '#04050f';
    this.ctx.fill();
  }

  // Vertical gradient so walls sink into the mist at their feet.
  wall(color, f, x, y, z0, z1) {
    if (this.mode !== 'body') return '#000';
    const g = this.ctx.createLinearGradient(0, this.at(x, y, z1)[1], 0, this.at(x, y, z0)[1]);
    g.addColorStop(0, shade(color, f * 1.08));
    g.addColorStop(1, shade(color, f * 0.66));
    return g;
  }

  box([x0, y0, x1, y1], z0, z1, color, { top = true, cast = true } = {}) {
    if (cast) this.cast([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z1);
    if (this.mode === 'shadow') return;
    this.poly([this.at(x0, y1, z0), this.at(x1, y1, z0), this.at(x1, y1, z1), this.at(x0, y1, z1)],
      this.wall(color, LIGHT.left, x0, y1, z0, z1));
    this.poly([this.at(x1, y1, z0), this.at(x1, y0, z0), this.at(x1, y0, z1), this.at(x1, y1, z1)],
      this.wall(color, LIGHT.right, x1, y1, z0, z1));
    if (top) {
      this.poly([this.at(x0, y0, z1), this.at(x1, y0, z1), this.at(x1, y1, z1), this.at(x0, y1, z1)],
        shade(color, LIGHT.top));
    }
  }

  // Maps (a, z) on a visible wall to the screen. `a` runs left to right as seen by the viewer.
  face([x0, y0, x1, y1], side) {
    return side === 2
      ? (a, z) => this.at(x0 + (x1 - x0) * a, y1, z)
      : (a, z) => this.at(x1, y1 - (y1 - y0) * a, z);
  }

  courses(rect, z0, z1, side, color, gap = 0.075) {
    if (this.mode !== 'body') return;
    const m = this.face(rect, side);
    let row = 0;
    for (let z = z0 + gap; z < z1 - 0.02; z += gap, row++) {
      for (let a = row % 2 ? 0.1 : 0.28; a < 0.9; a += 0.36) {
        if (this.rand() < 0.45) this.line([m(a, z), m(Math.min(0.96, a + 0.15), z)], color, 0.01);
      }
    }
  }

  // Roof with its ridge along x or y, after rotation.
  gable([x0, y0, x1, y1], z, h, roof, wall, along, over = 0.05) {
    const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
    const drop = over * 0.9;
    if (this.mode === 'shadow') {
      this.cast(along === 'x' ? [[x0, my], [x1, my]] : [[mx, y0], [mx, y1]], z + h);
      this.cast([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z);
      return;
    }
    let slope, ridge, f;
    if (along === 'x') {
      this.poly([this.at(x1, y1, z), this.at(x1, y0, z), this.at(x1, my, z + h)], shade(wall, LIGHT.right));
      slope = [[x0 - over, y1 + over, z - drop], [x1 + over, y1 + over, z - drop], [x1 + over, my, z + h], [x0 - over, my, z + h]];
      f = LIGHT.left * 1.06;
    } else {
      this.poly([this.at(x0, y1, z), this.at(x1, y1, z), this.at(mx, y1, z + h)], shade(wall, LIGHT.left));
      slope = [[x1 + over, y1 + over, z - drop], [x1 + over, y0 - over, z - drop], [mx, y0 - over, z + h], [mx, y1 + over, z + h]];
      f = LIGHT.right * 1.02;
    }
    ridge = [this.at(...slope[3]), this.at(...slope[2])];
    this.poly(slope.map((p) => this.at(...p)), shade(roof, f));
    this.shingles(slope, roof, f);
    this.line(ridge, 'rgba(198,214,255,0.5)', 0.016);
  }

  shingles([a, b, c, d], color, f) {
    if (this.mode !== 'body') return;
    const lerp = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t);
    for (let i = 1; i < 6; i++) {
      const t = i / 6;
      const l = lerp(a, d, t);
      const r = lerp(b, c, t);
      this.line([this.at(...l), this.at(...r)], shade(color, f * 0.72, 0.75), 0.011);
      for (let k = 0; k < 3; k++) {
        const s = this.rand() * 0.9;
        this.line([this.at(...lerp(l, r, s)), this.at(...lerp(l, r, s + 0.09))], shade(color, f * 1.5, 0.55), 0.014);
      }
    }
  }

  spire([x0, y0, x1, y1], z, h, roof, over = 0.04) {
    const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
    this.cast([[mx, my]], z + h);
    this.cast([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z);
    if (this.mode === 'shadow') return;
    const tip = this.at(mx, my, z + h);
    const [a, b, c] = [this.at(x0 - over, y1 + over, z), this.at(x1 + over, y1 + over, z), this.at(x1 + over, y0 - over, z)];
    this.poly([a, b, tip], shade(roof, LIGHT.left * 1.06));
    this.poly([b, c, tip], shade(roof, LIGHT.right));
    if (this.mode === 'body') {
      const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      for (let t = 0.18; t < 0.85; t += 0.17) {
        this.line([lerp(a, tip, t), lerp(b, tip, t)], shade(roof, 0.7, 0.7), 0.01);
        this.line([lerp(b, tip, t), lerp(c, tip, t)], shade(roof, 0.42, 0.7), 0.01);
      }
      this.line([b, tip], 'rgba(198,214,255,0.4)', 0.012);
    }
  }

  drum(x, y, r, z0, z1, color) {
    this.cast(this.ring(x, y, r), z1);
    if (this.mode === 'shadow') return;
    const { ctx } = this;
    const [cx, by] = this.at(x, y, z0);
    const [tx, ty] = this.at(x, y, z1);
    const rx = r * this.grow * this.tw * 0.707;
    const ry = r * this.grow * this.th * 0.707;
    ctx.beginPath();
    ctx.moveTo(cx - rx, by);
    ctx.ellipse(cx, by, rx, ry, 0, Math.PI, 0, true);
    ctx.lineTo(tx + rx, ty);
    ctx.ellipse(tx, ty, rx, ry, 0, 0, Math.PI, true);
    ctx.closePath();
    if (this.mode === 'glow') { this.erase(); return; }
    const g = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0);
    g.addColorStop(0, shade(color, 0.92));
    g.addColorStop(0.28, shade(color, 1.14));
    g.addColorStop(0.62, shade(color, 0.74));
    g.addColorStop(1, shade(color, 0.5));
    ctx.fillStyle = g;
    ctx.fill();
    this.stroke();
  }

  cone(x, y, r, z, h, roof) {
    this.cast([[x, y]], z + h);
    this.cast(this.ring(x, y, r), z);
    if (this.mode === 'shadow') return;
    const { ctx } = this;
    const [cx, cy] = this.at(x, y, z);
    const [tx, ty] = this.at(x, y, z + h);
    const rx = r * this.grow * this.tw * 0.707;
    const ry = r * this.grow * this.th * 0.707;
    ctx.beginPath();
    ctx.moveTo(cx - rx, cy);
    ctx.ellipse(cx, cy, rx, ry, 0, Math.PI, 0, true);
    ctx.quadraticCurveTo(cx + rx * 0.3, cy - (cy - ty) * 0.42, tx, ty);
    ctx.quadraticCurveTo(cx - rx * 0.3, cy - (cy - ty) * 0.42, cx - rx, cy);
    ctx.closePath();
    if (this.mode === 'glow') { this.erase(); return; }
    const g = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0);
    g.addColorStop(0, shade(roof, 1));
    g.addColorStop(0.3, shade(roof, 1.3));
    g.addColorStop(0.62, shade(roof, 0.74));
    g.addColorStop(1, shade(roof, 0.5));
    ctx.fillStyle = g;
    ctx.fill();
    this.stroke();
  }

  ring(x, y, r) {
    return Array.from({ length: 10 }, (_, i) => [x + (r / 1.414) * 1.41 * Math.cos((i * Math.PI) / 5), y + r * Math.sin((i * Math.PI) / 5)]);
  }

  erase() {
    this.ctx.globalCompositeOperation = 'destination-out';
    this.ctx.fillStyle = '#000';
    this.ctx.fill();
    this.ctx.globalCompositeOperation = 'source-over';
  }

  stroke() {
    this.ctx.strokeStyle = INK;
    this.ctx.lineWidth = Math.max(0.6, this.tw * 0.012);
    this.ctx.stroke();
  }

  // A pointed window on a mapped wall. Dark in the body, warm in the glow.
  window(map, a, z, w, h, { lit = 0.86, frame = '#8f9ac0', round = false } = {}) {
    const on = this.rand() < lit;
    const warm = this.pick(['#ffd980', '#ffcb66', '#ffe39a']);
    if (this.mode === 'shadow') return;
    const { ctx } = this;
    const pane = (grow) => {
      const l = map(a - w / 2 - grow, z - grow);
      const r = map(a + w / 2 + grow, z - grow);
      const lu = map(a - w / 2 - grow, z + h * (round ? 1 : 0.62) + grow);
      const ru = map(a + w / 2 + grow, z + h * (round ? 1 : 0.62) + grow);
      const tip = map(a, z + h + grow * 1.4);
      ctx.beginPath();
      ctx.moveTo(...l);
      ctx.lineTo(...lu);
      if (!round) {
        ctx.quadraticCurveTo(lu[0], (lu[1] + tip[1]) / 2, ...tip);
        ctx.quadraticCurveTo(ru[0], (ru[1] + tip[1]) / 2, ...ru);
      } else ctx.lineTo(...ru);
      ctx.lineTo(...r);
      ctx.closePath();
    };
    if (this.mode === 'glow') {
      if (!on) return;
      ctx.save();
      ctx.shadowColor = 'rgba(255,186,84,0.95)';
      ctx.shadowBlur = this.tw * 0.1;
      pane(0);
      ctx.fillStyle = warm;
      ctx.fill();
      ctx.fill();
      ctx.restore();
    } else {
      pane(0.018);
      ctx.fillStyle = shade(frame, 0.62);
      ctx.fill();
      pane(0);
      ctx.fillStyle = '#0b1024';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(...map(a, z));
    ctx.lineTo(...map(a, z + h * 0.9));
    ctx.moveTo(...map(a - w / 2, z + h * 0.45));
    ctx.lineTo(...map(a + w / 2, z + h * 0.45));
    ctx.strokeStyle = this.mode === 'glow' ? 'rgba(92,48,16,0.75)' : 'rgba(90,102,140,0.5)';
    ctx.lineWidth = Math.max(0.4, this.tw * 0.009);
    ctx.stroke();
  }

  door(map, a, w, h, color = '#1b1730') {
    if (this.mode !== 'body') return;
    const { ctx } = this;
    const tip = map(a, h);
    const [lu, ru] = [map(a - w / 2, h * 0.68), map(a + w / 2, h * 0.68)];
    ctx.beginPath();
    ctx.moveTo(...map(a - w / 2, 0));
    ctx.lineTo(...lu);
    ctx.quadraticCurveTo(lu[0], tip[1], ...tip);
    ctx.quadraticCurveTo(ru[0], tip[1], ...ru);
    ctx.lineTo(...map(a + w / 2, 0));
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(150,164,205,0.55)';
    ctx.lineWidth = Math.max(0.5, this.tw * 0.014);
    ctx.stroke();
  }

  // A light that belongs to the glow layer: lamps, lanterns, candles.
  lamp(x, y, z, r = 0.05) {
    if (this.mode === 'shadow') return;
    const { ctx } = this;
    const [sx, sy] = this.at(x, y, z);
    if (this.mode === 'glow') {
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 4.3 * this.tw);
      g.addColorStop(0, 'rgba(255,214,130,0.9)');
      g.addColorStop(0.18, 'rgba(255,190,96,0.34)');
      g.addColorStop(1, 'rgba(255,170,70,0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - r * 4.3 * this.tw, sy - r * 4.3 * this.tw, r * 8.6 * this.tw, r * 8.6 * this.tw);
    }
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.55 * this.tw, 0, 7);
    ctx.fillStyle = this.mode === 'glow' ? '#ffe7ae' : '#2a3150';
    ctx.fill();
  }
}
