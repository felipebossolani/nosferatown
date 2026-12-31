// Original tile art, drawn in code. `ground` paints the flat part of a tile, `standing` the part
// that rises from it. Both receive a Kit already turned to the tile's rotation.
import { shade } from './iso.js';
import { TILE_KEYS, SOCKET } from './tiles.js';

const COBBLE = '#252d49';
const PAVING = '#434d70';
const LAWN = '#1f3b40';
const QUAY = '#56618a';
const STONES = ['#5b678f', '#66708f', '#6a6488', '#54698c', '#70739a', '#5c5f86'];
const PLASTERS = ['#7d82a6', '#8a86a4', '#70809f', '#7b7596', '#8790ac'];
const ROOFS = ['#3b3f74', '#4a3f70', '#30507a', '#54486f', '#2f5a6c', '#44508a'];
const TIMBER = '#262445';

export const CHANNEL = 0.34; // canal width, in tiles
export const DEPTH = 0.085;

const tall = {
  cathedral: 3.7, watchtower: 2.05, corner_tower: 1.75, clock_tower: 2.15, archway: 1.35,
  house_crooked: 1.55, house_gable: 1.45, cottage: 1.05, manor: 1.6,
  row_house: 1.4, row_end_left: 1.45, row_end_right: 1.45,
  grove: 0.95, graveyard: 0.75, garden: 0.8, garden_corner: 0.85, garden_walk: 0.7, hedge: 0.5,
  rampart: 0.75, ruin: 0.75, courtyard: 0.6, bridge: 0.5, footbridge: 0.45, square: 0.8, well: 0.65,
  stairs: 0.5, street: 0.6, street_bend: 0.6, street_fork: 0.6, canal_end: 0.5, canal_garden: 0.7,
  canal_straight: 0, canal_bend: 0, canal_fork: 0,
};
// Height of each base tile in tile widths; 0 means nothing stands on it.
export const HEIGHTS = TILE_KEYS.map((k) => tall[k] ?? 1);

// The open parts of a canal, as rectangles in board space: one per arm, then the middle.
export function channel(side, width = CHANNEL) {
  const a = 0.5 - width / 2;
  const b = 0.5 + width / 2;
  const arms = [[a, 0, b, a], [b, a, 1, b], [a, b, b, 1], [0, a, a, b]];
  return { arms: arms.map((r, d) => (side[d] === SOCKET.canal ? r : null)), middle: [a, a, b, b] };
}

function flat(k, [x0, y0, x1, y1], fill, ink = false) {
  k.poly([k.at(x0, y0), k.at(x1, y0), k.at(x1, y1), k.at(x0, y1)], fill, ink);
}

function stones(k, count, tone, [x0, y0, x1, y1] = [0, 0, 1, 1]) {
  for (let i = 0; i < count; i++) {
    const x = k.between(x0 + 0.02, x1 - 0.1);
    const y = k.between(y0 + 0.02, y1 - 0.08);
    const w = k.between(0.04, 0.09);
    flat(k, [x, y, x + w, y + w * 0.7], shade(tone, k.between(0.8, 1.28), 0.75));
  }
}

// `side` is already rotated: board directions, not tile directions.
export function ground(k, base, side) {
  const key = TILE_KEYS[base];
  flat(k, [0, 0, 1, 1], shade(COBBLE, k.between(0.94, 1.06)));
  stones(k, 14, COBBLE);

  const green = side.map((s) => s === SOCKET.garden);
  if (green.some(Boolean)) {
    const canal = side.some((s) => s === SOCKET.canal);
    const inset = 0.16;
    const lawn = canal || side.filter((s) => s === SOCKET.garden).length === 0
      ? [0, 0, 1, 1]
      : [green[3] ? 0 : inset, green[0] ? 0 : inset, green[1] ? 1 : 1 - inset, green[2] ? 1 : 1 - inset];
    if (side.includes(SOCKET.street) || side.includes(SOCKET.wall)) {
      if (green[0]) lawn[3] = 0.45; else if (green[2]) lawn[1] = 0.55;
      else if (green[1]) lawn[0] = 0.55; else lawn[2] = 0.45;
      for (const d of [0, 1, 2, 3]) if (side[d] === SOCKET.wall) {
        if (d === 0) lawn[1] = 0; if (d === 1) lawn[2] = 1; if (d === 2) lawn[3] = 1; if (d === 3) lawn[0] = 0;
      }
    }
    flat(k, lawn, shade(LAWN, k.between(0.95, 1.08)));
    for (let i = 0; i < 16; i++) {
      const x = k.between(lawn[0] + 0.03, lawn[2] - 0.03);
      const y = k.between(lawn[1] + 0.03, lawn[3] - 0.03);
      const [sx, sy] = k.at(x, y);
      const s = k.tw * 0.022;
      k.line([[sx, sy], [sx + s * k.between(-0.7, 0.7), sy - s * 1.5]], shade('#4f8a80', k.between(0.7, 1.15), 0.65), 0.01);
    }
  }

  if (side.includes(SOCKET.street)) {
    const w = key === 'square' ? 0.86 : 0.46;
    const { arms, middle } = channel(side.map((s) => (s === SOCKET.street ? SOCKET.canal : 0)), w);
    const parts = [middle, ...arms.filter(Boolean)];
    for (const [x0, y0, x1, y1] of parts) {
      flat(k, [Math.max(0, x0 - 0.03), Math.max(0, y0 - 0.03), Math.min(1, x1 + 0.03), Math.min(1, y1 + 0.03)], shade(PAVING, 0.72));
    }
    for (const r of parts) flat(k, r, shade(PAVING, 1));
    for (const r of parts) stones(k, Math.ceil((r[2] - r[0]) * (r[3] - r[1]) * 44), PAVING, r);
  }

  if (side.includes(SOCKET.canal)) canal(k, side);
}

function trace(k, parts, dz = 0) {
  k.ctx.beginPath();
  for (const [x0, y0, x1, y1] of parts) {
    const p = [k.at(x0, y0, dz), k.at(x1, y0, dz), k.at(x1, y1, dz), k.at(x0, y1, dz)];
    p.forEach(([x, y], i) => (i ? k.ctx.lineTo(x, y) : k.ctx.moveTo(x, y)));
    k.ctx.closePath();
  }
}

// Water sits below the rim, so on screen it is shifted down. Reaching past the tile edge keeps
// that shift from opening a gap at the seam between two tiles.
const past = ([x0, y0, x1, y1]) => [x0 === 0 ? -0.3 : x0, y0 === 0 ? -0.3 : y0, x1, y1];

function canal(k, side) {
  const { ctx } = k;
  const rim = channel(side, CHANNEL + 0.13);
  const open = channel(side);
  const parts = [open.middle, ...open.arms.filter(Boolean)];
  const rims = [rim.middle, ...rim.arms.filter(Boolean)];
  trace(k, rims);
  ctx.fillStyle = shade(QUAY, 1.06);
  ctx.fill();
  for (const r of rims) stones(k, 6, QUAY, r);
  ctx.save();
  trace(k, parts);
  ctx.clip();
  trace(k, parts);
  ctx.fillStyle = '#20284a';
  ctx.fill();
  trace(k, parts.map(past), -DEPTH);
  ctx.fillStyle = '#0a1024';
  ctx.fill();
  ctx.restore();
}

// Paints blood into a canal cell. `reach` holds how full each arm is (0..1, grown from the tile
// edge when `inward`, from the middle otherwise) and how full the middle is.
export function blood(k, side, reach, inward, middle) {
  const { ctx } = k;
  const open = channel(side);
  const parts = [open.middle, ...open.arms.filter(Boolean)];
  ctx.save();
  trace(k, parts);
  ctx.clip();
  const wet = [];
  open.arms.forEach((r, d) => {
    const f = reach[d];
    if (!r || f <= 0) return;
    const [x0, y0, x1, y1] = r;
    const fromLow = (d === 0 || d === 3) === inward[d];
    if (d === 0 || d === 2) wet.push(fromLow ? [x0, y0, x1, y0 + (y1 - y0) * f] : [x0, y1 - (y1 - y0) * f, x1, y1]);
    else wet.push(fromLow ? [x0, y0, x0 + (x1 - x0) * f, y1] : [x1 - (x1 - x0) * f, y0, x1, y1]);
  });
  if (middle > 0) {
    const [x0, y0, x1, y1] = open.middle;
    const d = Math.max(0, inward.indexOf(true));
    const g = middle;
    wet.push(d === 0 ? [x0, y0, x1, y0 + (y1 - y0) * g] : d === 1 ? [x1 - (x1 - x0) * g, y0, x1, y1]
      : d === 2 ? [x0, y1 - (y1 - y0) * g, x1, y1] : [x0, y0, x0 + (x1 - x0) * g, y1]);
  }
  trace(k, wet.map(past), -DEPTH + 0.015);
  ctx.fillStyle = '#b00d22';
  ctx.fill();
  ctx.restore();
}

// Where the fountain bowls stand on the cathedral tile.
export const BOWLS = [[1.17, 0.5], [0.5, 1.17]];

// ---- standing parts ----

const SIDES = [2, 1];

function rows(k, rect, z0, z1, { cols = [2, 2], w = 0.13, h = 0.17, skip = [], lit } = {}) {
  SIDES.forEach((side, i) => {
    const m = k.face(rect, side);
    const n = cols[i];
    const span = side === 2 ? rect[2] - rect[0] : rect[3] - rect[1];
    const ww = Math.min(0.3, w * (0.42 / span));
    for (let z = z0; z + h <= z1; z += h + 0.13) {
      for (let c = 0; c < n; c++) {
        if (skip.some(([s, col, zz]) => s === side && col === c && Math.abs(zz - z) < 0.02)) { k.rand(); k.rand(); continue; }
        k.window(m, (c + 0.5) / n, z, ww, h, { lit });
      }
    }
  });
}

function timber(k, rect, z0, z1) {
  if (k.mode !== 'body') return;
  for (const side of SIDES) {
    const m = k.face(rect, side);
    const c = shade(TIMBER, side === 2 ? 1 : 0.75);
    for (const a of [0.03, 0.5, 0.97]) k.line([m(a, z0), m(a, z1)], c, 0.022);
    k.line([m(0, z0), m(1, z0)], c, 0.026);
    k.line([m(0, z1), m(1, z1)], c, 0.022);
    if (k.rand() < 0.7) k.line([m(0.03, z0), m(0.28, z1)], c, 0.016);
    if (k.rand() < 0.7) k.line([m(0.97, z0), m(0.72, z1)], c, 0.016);
  }
}

function chimney(k, x, y, z0, z1) {
  k.box([x - 0.045, y - 0.045, x + 0.045, y + 0.045], z0, z1, '#59608a', { cast: false });
  k.smoke.push(k.at(x, y, z1 + 0.02));
}

// The door goes on the front when the viewer can see it.
function entrance(k, rect, w = 0.24, h = 0.24) {
  const f = k.facing(2);
  if (f !== 2 && f !== 1) return;
  k.door(k.face(rect, f), 0.5, w, h);
}

function axis(k, local) { return (local === 'u') === (k.turn % 2 === 0) ? 'x' : 'y'; }

function tree(k, x, y, h, bare = true) {
  k.cast([[x, y]], h * 0.9);
  const [sx, sy] = k.at(x, y);
  const px = k.tw * h;
  if (k.mode !== 'body') {
    if (k.mode === 'shadow') { k.cast([[x - 0.05, y], [x + 0.05, y], [x, y + 0.05]], h * 0.8); }
    return;
  }
  const { ctx } = k;
  if (!bare) {
    ctx.beginPath();
    ctx.moveTo(sx, sy - px);
    ctx.bezierCurveTo(sx + px * 0.2, sy - px * 0.5, sx + px * 0.2, sy - px * 0.1, sx, sy);
    ctx.bezierCurveTo(sx - px * 0.2, sy - px * 0.1, sx - px * 0.2, sy - px * 0.5, sx, sy - px);
    const g = ctx.createLinearGradient(sx - px * 0.15, 0, sx + px * 0.15, 0);
    g.addColorStop(0, '#3d6c70');
    g.addColorStop(1, '#122a35');
    ctx.fillStyle = g;
    ctx.fill();
    k.stroke();
    return;
  }
  const branch = (bx, by, len, angle, w, depth) => {
    const ex = bx + Math.cos(angle) * len;
    const ey = by + Math.sin(angle) * len;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx + (ex - bx) * 0.5 + len * 0.12, by + (ey - by) * 0.5, ex, ey);
    ctx.strokeStyle = depth > 2 ? '#6f7aa6' : '#8d98c4';
    ctx.lineWidth = w;
    ctx.stroke();
    if (depth === 0) return;
    const n = depth > 2 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      branch(ex, ey, len * k.between(0.56, 0.76), angle + (i - (n - 1) / 2) * k.between(0.55, 0.95) + k.between(-0.15, 0.15), w * 0.62, depth - 1);
    }
  };
  branch(sx, sy, px * 0.36, -Math.PI / 2 + k.between(-0.12, 0.12), Math.max(1, px * 0.055), 3);
}

function hedge(k, rect, h = 0.12) { k.box(rect, 0, h, '#2f5f60'); }

function post(k, u, v, h = 0.34) {
  const [x, y] = k.spin(u, v);
  if (k.mode === 'body') k.line([k.at(x, y), k.at(x, y, h)], '#141a33', 0.022);
  k.lamp(x, y, h + 0.02, 0.055);
}

function crenels(k, [x0, y0, x1, y1], z, color, n = 3) {
  const s = 0.055;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const x = x0 + (x1 - x0 - s) * t;
    k.box([x, y0, x + s, y0 + s], z, z + 0.07, color, { cast: false });
  }
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const y = y0 + (y1 - y0 - s) * t;
    k.box([x1 - s, y, x1, y + s], z, z + 0.07, color, { cast: false });
  }
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const x = x0 + (x1 - x0 - s) * t;
    k.box([x, y1 - s, x + s, y1], z, z + 0.07, color, { cast: false });
  }
}

const draw = {
  cathedral(k) {
    const wall = '#8c98ca';
    const roof = '#39479a';
    k.grow = 1.4;
    k.box([0.14, 0.08, 0.86, 0.86], 0, 0.07, '#525d88');
    const aisle = [0.2, 0.14, 0.8, 0.74];
    k.box(aisle, 0.07, 0.5, wall);
    k.poly([k.at(0.8, 0.74, 0.5), k.at(0.8, 0.14, 0.5), k.at(0.66, 0.14, 0.72), k.at(0.66, 0.74, 0.72)], shade(roof, 0.62));
    const east = k.face(aisle, 1);
    for (let i = 0; i < 4; i++) k.window(east, 0.14 + i * 0.24, 0.17, 0.1, 0.25, { lit: 1 });
    const nave = [0.34, 0.12, 0.66, 0.76];
    k.box(nave, 0.5, 1.02, wall);
    const clere = k.face(nave, 1);
    for (let i = 0; i < 4; i++) k.window(clere, 0.14 + i * 0.24, 0.72, 0.1, 0.2, { lit: 1 });
    k.gable(nave, 1.02, 0.42, roof, wall, 'y', 0.03);
    k.spire([0.46, 0.3, 0.54, 0.38], 1.36, 0.62, '#4a559a', 0.01);
    for (let i = 0; i < 4; i++) {
      const y = 0.2 + i * 0.15;
      k.line([k.at(0.66, y, 0.86), k.at(0.82, y, 0.52)], '#8c97c6', 0.026);
      k.spire([0.79, y - 0.025, 0.84, y + 0.025], 0.52, 0.16, '#6a76ab', 0);
    }
    const front = [0.3, 0.7, 0.7, 0.84];
    k.box(front, 0.07, 1.12, '#98a4d6');
    k.gable(front, 1.12, 0.3, roof, '#98a4d6', 'y', 0.02);
    const f = k.face(front, 2);
    k.door(f, 0.5, 0.42, 0.42, '#15122a');
    for (const a of [0.14, 0.86]) k.window(f, a, 0.2, 0.14, 0.24, { lit: 1 });
    rose(k, f, 0.5, 0.8);
    k.window(f, 0.5, 1.12, 0.16, 0.14, { lit: 1 });
    for (const x of [0.13, 0.7]) {
      const t = [x, 0.66, x + 0.17, 0.85];
      k.box(t, 0.07, 1.36, '#9ca8da');
      for (const side of SIDES) {
        const m = k.face(t, side);
        k.window(m, 0.5, 0.26, 0.34, 0.26, { lit: 1 });
        k.window(m, 0.5, 0.66, 0.34, 0.26, { lit: 1 });
        k.window(m, 0.5, 1.04, 0.42, 0.24, { lit: 1 });
        for (const z of [0.58, 0.98]) k.line([m(0, z), m(1, z)], 'rgba(180,194,240,0.45)', 0.016);
      }
      k.spire(t, 1.36, 0.82, roof, 0.02);
      const [tx, ty] = k.at(x + 0.085, 0.755, 2.18);
      k.line([[tx, ty + k.tw * 0.02], [tx, ty - k.tw * 0.09]], '#c9d4ff', 0.018);
      k.line([[tx - k.tw * 0.03, ty - k.tw * 0.055], [tx + k.tw * 0.03, ty - k.tw * 0.055]], '#c9d4ff', 0.018);
    }
    k.grow = 1;
    // The fountain: one bowl over each canal the viewer can see.
    for (const [x, y] of BOWLS) {
      k.drum(x, y, 0.05, 0, 0.2, '#6a76a6');
      k.drum(x, y, 0.13, 0.2, 0.27, '#8b97c8');
    }
  },

  bridge(k) {
    const stone = '#707ba6';
    // Deck along the street axis (tile space east-west), parapets on both sides.
    const deck = [[0.02, 0.27], [0.98, 0.73]];
    const r = k.rect(deck[0][0], deck[0][1], deck[1][0], deck[1][1]);
    const alongX = axis(k, 'u') === 'x';
    const arc = (t) => 0.02 + 0.15 * Math.sin(Math.PI * t);
    const P = (t, s, z) => (alongX ? k.at(r[0] + (r[2] - r[0]) * t, r[1] + (r[3] - r[1]) * s, z) : k.at(r[0] + (r[2] - r[0]) * s, r[1] + (r[3] - r[1]) * t, z));
    const strip = (s0, s1, lift, fill) => {
      const pts = [];
      for (let i = 0; i <= 10; i++) pts.push(P(i / 10, s0, arc(i / 10) + lift));
      for (let i = 10; i >= 0; i--) pts.push(P(i / 10, s1, arc(i / 10) + lift));
      k.poly(pts, fill);
    };
    const side = (s, lift, f) => {
      const pts = [];
      for (let i = 0; i <= 10; i++) pts.push(P(i / 10, s, arc(i / 10) + lift));
      for (let i = 10; i >= 0; i--) {
        const t = i / 10;
        const under = Math.abs(t - 0.5) < 0.2 ? 0.1 * Math.sqrt(1 - ((t - 0.5) / 0.2) ** 2) : -0.0;
        pts.push(P(t, s, under));
      }
      k.poly(pts, shade(stone, f));
    };
    k.cast([[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]], 0.12);
    strip(0, 1, 0, shade(PAVING, 1.12));
    strip(0, 0.1, 0.09, shade(stone, 1.25));
    side(1, 0.09, alongX ? 1 : 0.6);
    strip(0.9, 1, 0.09, shade(stone, 1.3));
    post(k, 0.12, 0.3, 0.36);
    post(k, 0.88, 0.7, 0.36);
  },

  footbridge(k) {
    const r = k.rect(0.2, 0.38, 0.8, 0.62);
    const alongX = axis(k, 'u') === 'x';
    const P = (t, s, z) => (alongX ? k.at(r[0] + (r[2] - r[0]) * t, r[1] + (r[3] - r[1]) * s, z) : k.at(r[0] + (r[2] - r[0]) * s, r[1] + (r[3] - r[1]) * t, z));
    const arc = (t) => 0.02 + 0.09 * Math.sin(Math.PI * t);
    k.cast([[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]], 0.08);
    for (let i = 0; i < 9; i++) {
      const [a, b] = [i / 9, (i + 0.86) / 9];
      k.poly([P(a, 0, arc(a)), P(b, 0, arc(b)), P(b, 1, arc(b)), P(a, 1, arc(a))], shade('#6b5f7d', k.between(0.85, 1.15)));
    }
    for (const s of [0, 1]) {
      const rail = [];
      for (let i = 0; i <= 8; i++) rail.push(P(i / 8, s, arc(i / 8) + 0.13));
      k.line(rail, '#8a7fa3', 0.022);
      for (const t of [0.02, 0.35, 0.65, 0.98]) k.line([P(t, s, arc(t)), P(t, s, arc(t) + 0.13)], '#8a7fa3', 0.02);
    }
  },

  canal_end(k) {
    const [x, y] = k.spin(0.5, 0.2);
    k.box([x - 0.03, y - 0.03, x + 0.03, y + 0.03], 0, 0.16, '#5d5578');
    post(k, 0.24, 0.3, 0.34);
  },
  canal_garden(k) {
    for (const [u, v] of [[0.13, 0.25], [0.87, 0.7]]) {
      const [x, y] = k.spin(u, v);
      tree(k, x, y, k.between(0.42, 0.62), false);
    }
  },

  street(k) { if (k.rand() < 0.6) post(k, 0.2, 0.5); },
  street_bend(k) { post(k, 0.2, 0.8); },
  street_fork(k) { post(k, 0.5, 0.82); },

  well(k) {
    const [x, y] = k.spin(0.5, 0.58);
    k.drum(x, y, 0.17, 0, 0.13, '#707ba6');
    if (k.mode === 'body') {
      const [cx, cy] = k.at(x, y, 0.13);
      k.ctx.beginPath();
      k.ctx.ellipse(cx, cy, k.tw * 0.115, k.th * 0.115, 0, 0, 7);
      k.ctx.fillStyle = '#080c1c';
      k.ctx.fill();
      k.ctx.strokeStyle = '#9aa6d4';
      k.ctx.lineWidth = k.tw * 0.022;
      k.ctx.stroke();
      k.line([k.at(x - 0.14, y, 0.1), k.at(x - 0.14, y, 0.42)], '#4d4868', 0.026);
      k.line([k.at(x + 0.14, y, 0.1), k.at(x + 0.14, y, 0.42)], '#4d4868', 0.026);
    }
    k.gable([x - 0.17, y - 0.1, x + 0.17, y + 0.1], 0.4, k.between(0.1, 0.2), k.pick(ROOFS), '#4d4868', k.pick(['x', 'y']), 0.02);
    if (k.rand() < 0.5) k.drum(x + 0.24, y + 0.16, 0.06, 0, 0.1, '#6d6080');
    k.lamp(x, y + 0.1, 0.33, 0.045);
  },

  stairs(k) {
    for (let i = 0; i < 4; i++) k.box(k.rect(0.28, 0.48 + i * 0.1, 0.72, 0.58 + i * 0.1), 0, 0.14 - i * 0.035, '#66719c', { cast: i === 0 });
    k.box(k.rect(0.2, 0.46, 0.28, 0.9), 0, 0.2, '#5a658f');
    k.box(k.rect(0.72, 0.46, 0.8, 0.9), 0, 0.2, '#5a658f');
    for (const u of [0.24, 0.76]) {
      const [x, y] = k.spin(u, 0.5);
      k.lamp(x, y, 0.25, 0.045);
    }
  },

  square(k) {
    k.drum(0.5, 0.5, 0.24, 0, 0.07, '#66719c');
    k.drum(0.5, 0.5, 0.15, 0.07, 0.14, '#7682b0');
    k.box([0.45, 0.45, 0.55, 0.55], 0.14, 0.34, '#7f8bba');
    k.spire([0.46, 0.46, 0.54, 0.54], 0.34, 0.34, '#8c98c8', 0);
    for (const [u, v] of [[0.16, 0.16], [0.84, 0.84], [0.16, 0.84], [0.84, 0.16]]) post(k, u, v, 0.32);
  },

  archway(k) {
    const wall = k.pick(STONES);
    const alongX = axis(k, 'u') === 'x';
    const full = k.rect(0, 0.3, 1, 0.7);
    const far = alongX ? [0, 0.3, 0.26, 0.7] : [0.3, 0, 0.7, 0.26];
    const near = alongX ? [0.74, 0.3, 1, 0.7] : [0.3, 0.74, 0.7, 1];
    k.box(far, 0, 0.42, wall);
    k.box(near, 0, 0.42, wall);
    const side = alongX ? 2 : 1;
    const m = k.face(full, side);
    // The spandrel over the passage, cut as an arch.
    if (k.mode !== 'shadow') {
      const top = 0.86;
      const pts = [m(0, 0.4), m(0, top), m(1, top), m(1, 0.4), m(0.74, 0.4)];
      for (let i = 1; i < 10; i++) { const t = i / 10; pts.push(m(0.74 - 0.48 * t, 0.26 + 0.17 * Math.sin(Math.PI * t) ** 0.7 + 0.0)); }
      pts.push(m(0.26, 0.4));
      k.poly(pts, k.wall(wall, side === 2 ? 1 : 0.6, 0.5, 0.5, 0.3, top));
      const other = side === 2 ? [k.at(full[2], full[3], 0.42), k.at(full[2], full[1], 0.42), k.at(full[2], full[1], top), k.at(full[2], full[3], top)]
        : [k.at(full[0], full[3], 0.42), k.at(full[2], full[3], 0.42), k.at(full[2], full[3], top), k.at(full[0], full[3], top)];
      k.poly(other, k.wall(wall, side === 2 ? 0.6 : 1, 0.5, 0.5, 0.42, top));
    }
    for (const a of [0.2, 0.5, 0.8]) k.window(m, a, 0.52, 0.1, 0.18);
    k.gable(full, 0.86, 0.3, k.pick(ROOFS), wall, alongX ? 'x' : 'y', 0.03);
    k.cast([[full[0], full[1]], [full[2], full[1]], [full[2], full[3]], [full[0], full[3]]], 0.8);
  },

  house_crooked(k) {
    k.lean = k.between(0.05, 0.13) * (k.rand() < 0.5 ? -1 : 1);
    const wall = k.pick(PLASTERS);
    const low = k.rect(0.24, 0.24, 0.76, 0.76);
    const h = k.between(0.36, 0.46);
    const up = [low[0] - 0.05, low[1] - 0.05, low[2] + 0.05, low[3] + 0.05];
    const top = h + k.between(0.3, 0.46);
    k.box(low, 0, h, k.pick(STONES));
    entrance(k, low);
    rows(k, low, 0.14, h, { cols: [2, 2], h: 0.15, skip: [] });
    k.box(up, h, top, wall);
    timber(k, up, h, top);
    rows(k, up, h + 0.08, top, { cols: [3, 3], h: 0.17, w: 0.1 });
    const along = k.rand() < 0.5 ? 'x' : 'y';
    k.gable(up, top, k.between(0.42, 0.6), k.pick(ROOFS), wall, along);
    chimney(k, along === 'x' ? up[0] + 0.14 : 0.62, along === 'x' ? 0.6 : up[1] + 0.12, top + 0.12, top + 0.62);
  },

  house_gable(k) {
    k.lean = k.between(-0.04, 0.04);
    const wall = k.pick(PLASTERS);
    const body = k.rect(0.2, 0.3, 0.8, 0.82);
    const h = k.between(0.46, 0.68);
    k.box(body, 0, h, wall);
    for (const s of SIDES) k.courses(body, 0, h, s, 'rgba(24,28,58,0.35)');
    entrance(k, body, 0.2);
    rows(k, body, 0.13, h + 0.02, { cols: k.turn % 2 ? [2, 3] : [3, 2], h: 0.17, w: 0.12 });
    const along = axis(k, k.rand() < 0.6 ? 'v' : 'u');
    const rh = k.between(0.4, 0.58);
    k.gable(body, h, rh, k.pick(ROOFS), wall, along);
    const m = k.face(body, along === 'x' ? 1 : 2);
    k.window(m, 0.5, h + 0.08, 0.16, 0.17);
    const [cx, cy] = [(body[0] + body[2]) / 2, (body[1] + body[3]) / 2];
    chimney(k, along === 'x' ? body[0] + 0.12 : cx + 0.12, along === 'x' ? cy + 0.12 : body[1] + 0.1, h + 0.1, h + rh + 0.06);
  },

  cottage(k) {
    const wall = k.pick(PLASTERS);
    const body = k.rect(0.22, 0.42, 0.74, 0.84);
    const h = k.between(0.26, 0.34);
    k.box(body, 0, h, wall);
    timber(k, body, 0.02, h);
    entrance(k, body, 0.2, 0.21);
    rows(k, body, 0.1, h + 0.04, { cols: [2, 2], h: 0.14, w: 0.13 });
    const along = axis(k, 'u');
    k.gable(body, h, 0.44, k.pick(ROOFS), wall, along, 0.07);
    chimney(k, body[2] - 0.12, body[1] + 0.14, h + 0.1, h + 0.55);
    const [x, y] = k.spin(0.86, 0.2);
    tree(k, x, y, 0.5, false);
  },

  manor(k) {
    const wall = k.pick(STONES);
    const roof = k.pick(ROOFS);
    const wing = k.rect(0.12, 0.34, 0.56, 0.8);
    const main = k.rect(0.46, 0.22, 0.88, 0.88);
    const h = k.between(0.42, 0.52);
    const parts = [
      [wing[0] + wing[1] + wing[2] + wing[3], () => {
        k.box(wing, 0, h, wall);
        rows(k, wing, 0.13, h, { cols: [2, 2] });
        k.gable(wing, h, 0.34, roof, wall, axis(k, 'u'));
      }],
      [main[0] + main[1] + main[2] + main[3], () => {
        const top = h + 0.24;
        k.box(main, 0, top, wall);
        for (const s of SIDES) k.courses(main, 0, top, s, 'rgba(20,24,52,0.35)');
        entrance(k, main, 0.26, 0.25);
        rows(k, main, 0.32, top + 0.02, { cols: k.turn % 2 ? [3, 2] : [2, 3], h: 0.2, w: 0.11 });
        k.gable(main, top, 0.5, roof, wall, axis(k, 'v'));
        chimney(k, (main[0] + main[2]) / 2 + 0.08, main[1] + 0.12, top + 0.2, top + 0.62);
      }],
    ];
    parts.sort((a, b) => a[0] - b[0]).forEach(([, f]) => f());
  },

  row_house(k) { rowHouse(k, 0, 1); },
  row_end_left(k) { rowHouse(k, 0.14, 1); },
  row_end_right(k) { rowHouse(k, 0, 0.86); },

  watchtower(k) {
    const wall = k.pick(STONES);
    const h = k.between(1.05, 1.25);
    k.drum(0.5, 0.5, 0.3, 0, 0.12, wall);
    k.drum(0.5, 0.5, 0.24, 0.12, h, wall);
    slits(k, 0.5, 0.5, 0.24, [0.3, 0.62, 0.9]);
    k.drum(0.5, 0.5, 0.31, h, h + 0.13, wall);
    slits(k, 0.5, 0.5, 0.31, [h + 0.0]);
    k.cone(0.5, 0.5, 0.35, h + 0.13, k.between(0.55, 0.7), k.pick(ROOFS));
  },

  corner_tower(k) {
    const wall = k.pick(STONES);
    const arms = [k.rect(0.6, 0.38, 1, 0.62), k.rect(0.38, 0.6, 0.62, 1)];
    const behind = arms.filter((r) => r[0] + r[1] < 0.9 && r[2] <= 0.62 && r[3] <= 0.62);
    const front = arms.filter((r) => !behind.includes(r));
    const arm = (r) => k.box(r, 0, 0.46, wall);
    behind.forEach(arm);
    const t = [0.27, 0.27, 0.73, 0.73];
    const h = k.between(0.86, 1.05);
    k.box(t, 0, h, wall);
    for (const s of SIDES) k.courses(t, 0, h, s, 'rgba(20,24,52,0.4)');
    rows(k, t, 0.5, h, { cols: [1, 1], h: 0.22, w: 0.12 });
    k.box([t[0] - 0.04, t[1] - 0.04, t[2] + 0.04, t[3] + 0.04], h, h + 0.08, wall);
    crenels(k, [t[0] - 0.04, t[1] - 0.04, t[2] + 0.04, t[3] + 0.04], h + 0.08, wall, 4);
    k.spire([0.36, 0.36, 0.64, 0.64], h + 0.1, 0.46, k.pick(ROOFS), 0.02);
    front.forEach(arm);
  },

  clock_tower(k) {
    const wall = k.pick(PLASTERS);
    const t = [0.3, 0.3, 0.7, 0.7];
    const h = k.between(1.12, 1.3);
    k.box([0.24, 0.24, 0.76, 0.76], 0, 0.14, wall);
    k.box(t, 0.14, h, wall);
    timber(k, t, 0.5, 0.52);
    rows(k, t, 0.24, 0.74, { cols: [1, 1], h: 0.2, w: 0.1 });
    clock(k, k.face(t, 2), h - 0.2);
    k.window(k.face(t, 1), 0.5, h - 0.3, 0.3, 0.22);
    k.box([0.26, 0.26, 0.74, 0.74], h, h + 0.06, wall);
    k.spire([0.28, 0.28, 0.72, 0.72], h + 0.06, 0.68, k.pick(ROOFS), 0.03);
  },

  garden(k) {
    for (const r of [[0.12, 0.12, 0.42, 0.42], [0.58, 0.12, 0.88, 0.42], [0.12, 0.58, 0.42, 0.88], [0.58, 0.58, 0.88, 0.88]]) hedge(k, r, 0.1);
    tree(k, 0.5, 0.5, 0.62, false);
  },
  hedge(k) {
    hedge(k, k.rect(0.1, 0.62, 0.42, 0.74));
    hedge(k, k.rect(0.58, 0.62, 0.9, 0.74));
    const [x, y] = k.spin(k.between(0.3, 0.7), 0.3);
    if (k.rand() < 0.55) tree(k, x, y, 0.42, false);
  },
  garden_corner(k) {
    const [x, y] = k.spin(k.between(0.55, 0.65), k.between(0.35, 0.45));
    tree(k, x, y, k.between(0.6, 0.78), k.rand() < 0.6);
    const [a, b] = k.spin(0.3, 0.68);
    k.box([a - 0.12, b - 0.05, a + 0.12, b + 0.05], 0.05, 0.1, '#6a7399');
  },
  garden_walk(k) {
    for (const [u, v] of [[0.3, 0.2], [0.7, 0.2], [0.3, 0.5], [0.7, 0.5], [0.3, 0.8], [0.7, 0.8]].map(([u, v]) => k.spin(u, v)).sort((a, b) => a[0] + a[1] - b[0] - b[1])) {
      tree(k, u, v, k.between(0.36, 0.5), false);
    }
  },
  graveyard(k) {
    const spots = [[0.25, 0.25], [0.5, 0.22], [0.75, 0.28], [0.3, 0.52], [0.68, 0.55], [0.5, 0.74]].map(([u, v]) => k.spin(u, v));
    spots.sort((a, b) => a[0] + a[1] - b[0] - b[1]);
    const crossAt = Math.floor(k.rand() * spots.length);
    spots.forEach(([x, y], i) => {
      const h = k.between(0.13, 0.21);
      k.lean = k.between(-0.35, 0.35);
      if (i === crossAt) {
        k.box([x - 0.02, y - 0.02, x + 0.02, y + 0.02], 0, 0.3, '#93a0cf');
        k.line([k.at(x - 0.07, y + 0.07, 0.22), k.at(x + 0.07, y - 0.07, 0.22)], '#93a0cf', 0.04);
      } else {
        k.box([x - 0.055, y - 0.02, x + 0.055, y + 0.02], 0, h, k.pick(['#8592c0', '#7682b0', '#939bc2']));
      }
      k.lean = 0;
    });
    const [x, y] = k.spin(0.86, 0.14);
    tree(k, x, y, 0.62, true);
  },
  grove(k) {
    const spots = Array.from({ length: 4 }, (_, i) => [0.28 + (i % 2) * 0.42 + k.between(-0.08, 0.08), 0.28 + (i >> 1) * 0.42 + k.between(-0.08, 0.08)]);
    spots.sort((a, b) => a[0] + a[1] - b[0] - b[1]).forEach(([x, y]) => tree(k, x, y, k.between(0.62, 0.88), true));
  },

  courtyard(k) {
    const what = Math.floor(k.rand() * 3);
    if (what === 0) {
      k.box([0.3, 0.34, 0.5, 0.54], 0, 0.17, '#665a78');
      k.box([0.52, 0.4, 0.68, 0.56], 0, 0.13, '#5d5272');
      k.box([0.34, 0.38, 0.47, 0.5], 0.17, 0.29, '#74678a');
    } else if (what === 1) {
      k.box([0.36, 0.36, 0.64, 0.64], 0, 0.16, '#6a75a2');
      k.box([0.44, 0.44, 0.56, 0.56], 0.16, 0.4, '#7f8bba');
      k.spire([0.45, 0.45, 0.55, 0.55], 0.4, 0.16, '#93a0cf', 0);
    } else {
      for (const [x, y] of [[0.34, 0.4], [0.52, 0.34], [0.46, 0.56]]) k.drum(x, y, 0.09, 0, 0.17, '#6d6080');
    }
    post(k, 0.76, 0.7, 0.36);
  },
  rampart(k) {
    const wall = k.pick(STONES);
    const r = k.rect(0, 0.38, 1, 0.62);
    k.box(r, 0, 0.46, wall);
    for (const s of SIDES) k.courses(r, 0, 0.46, s, 'rgba(20,24,52,0.45)');
    merlons(k, r, 0.46, wall, 0, 1);
  },
  ruin(k) {
    const wall = k.pick(STONES);
    const steps = [[0.36, 0.56, 0.14], [0.56, 0.76, 0.27], [0.76, 1, 0.46]];
    steps.map(([a, b, h]) => [k.rect(a, 0.38, b, 0.62), h]).sort((a, b) => a[0][0] + a[0][1] - b[0][0] - b[0][1])
      .forEach(([r, h]) => { k.box(r, 0, h, wall); for (const s of SIDES) k.courses(r, 0, h, s, 'rgba(20,24,52,0.45)'); });
    for (let i = 0; i < 4; i++) {
      const [x, y] = k.spin(k.between(0.12, 0.34), k.between(0.3, 0.72));
      k.box([x, y, x + 0.07, y + 0.06], 0, 0.06, wall);
    }
  },
};

function merlons(k, [x0, y0, x1, y1], z, color) {
  const alongX = x1 - x0 > y1 - y0;
  for (let i = 0; i < 4; i++) {
    const t = 0.04 + i * 0.25;
    if (alongX) for (const y of [y0, y1 - 0.06]) k.box([t, y, t + 0.13, y + 0.06], z, z + 0.1, color, { cast: false });
    else for (const x of [x0, x1 - 0.06]) k.box([x, t, x + 0.06, t + 0.13], z, z + 0.1, color, { cast: false });
  }
}

function rowHouse(k, from, to) {
  const wall = k.pick(PLASTERS);
  const other = k.pick(PLASTERS);
  const h = 0.56;
  const body = k.rect(from, 0.34, to, 0.8);
  k.box(body, 0, h, wall);
  // Two narrow fronts share the tile, so a row reads as many houses.
  const f = k.facing(2);
  const seen = f === 1 || f === 2;
  const along = axis(k, 'u');
  const side = along === 'x' ? 2 : 1;
  const m = k.face(body, side);
  if (seen) k.poly([m(0.5, 0), m(1, 0), m(1, h), m(0.5, h)], k.wall(other, side === 2 ? 1 : 0.6, body[2], body[3], 0, h));
  for (const a of [0.14, 0.36, 0.64, 0.86]) k.window(m, a, 0.35, 0.1, 0.16);
  if (seen) {
    k.door(m, 0.14, 0.13, 0.25);
    k.window(m, 0.36, 0.1, 0.1, 0.15);
    k.window(m, 0.64, 0.1, 0.1, 0.15);
    k.door(m, 0.86, 0.13, 0.25);
  } else for (const a of [0.25, 0.75]) k.window(m, a, 0.1, 0.1, 0.15);
  const end = k.face(body, side === 2 ? 1 : 2);
  if ((side === 2 ? body[2] : body[3]) < 0.99) k.window(end, 0.5, 0.33, 0.2, 0.18);
  const roof = k.pick(ROOFS);
  k.gable(body, h, 0.36, roof, wall, along, 0.0);
  // Dormers with their own little gables.
  for (const a of [0.25, 0.75]) {
    const [bx, by] = side === 2 ? [body[0] + (body[2] - body[0]) * a, body[3]] : [body[2], body[3] - (body[3] - body[1]) * a];
    const d = side === 2 ? [bx - 0.1, by - 0.16, bx + 0.1, by + 0.0] : [bx - 0.16, by - 0.1, bx + 0.0, by + 0.1];
    k.box(d, h, h + 0.13, wall, { cast: false });
    k.window(k.face(d, side), 0.5, h + 0.02, 0.4, 0.14);
    if (k.mode !== 'shadow') k.gable(d, h + 0.13, 0.17, roof, wall, along === 'x' ? 'y' : 'x', 0.02);
  }
  const c = along === 'x' ? [body[0] + 0.5 * (body[2] - body[0]), 0.5] : [0.5, body[1] + 0.5 * (body[3] - body[1])];
  chimney(k, c[0], c[1], h + 0.2, h + 0.56);
}

function slits(k, x, y, r, heights) {
  for (const z of heights) {
    for (const angle of [2.35, 1.2]) {
      const px = x + Math.cos(angle - 0.78 + 0.0) * r * 0.98;
      const py = y + Math.sin(angle - 0.78 + 0.0) * r * 0.98;
      const map = (a, zz) => { const p = k.at(px, py, zz); return [p[0] + (a - 0.5) * k.tw * 0.32, p[1]]; };
      k.window(map, 0.5, z + 0.02, 0.24, 0.16, { lit: 0.95 });
    }
  }
}

function rose(k, m, a, z) {
  if (k.mode === 'shadow') return;
  const { ctx } = k;
  const [cx, cy] = m(a, z);
  const r = k.tw * k.grow * 0.1;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.transform(0.86, 0.32, 0, 1, 0, 0);
  if (k.mode === 'glow') { ctx.shadowColor = 'rgba(255,190,90,0.95)'; ctx.shadowBlur = k.tw * 0.14; }
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, 7);
  ctx.fillStyle = k.mode === 'glow' ? '#ffd676' : '#0b1024';
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = k.mode === 'glow' ? 'rgba(92,48,16,0.8)' : '#97a3d2';
  ctx.lineWidth = Math.max(0.5, k.tw * 0.012);
  for (let i = 0; i < 8; i++) {
    const t = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(t) * r * 0.3, Math.sin(t) * r * 0.3);
    ctx.lineTo(Math.cos(t) * r, Math.sin(t) * r);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.3, 0, 7);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, 7);
  ctx.stroke();
  ctx.restore();
}

function clock(k, m, z) {
  const hour = k.rand() * 6.28;
  if (k.mode === 'shadow') return;
  const { ctx } = k;
  const ring = (r) => {
    ctx.beginPath();
    for (let i = 0; i <= 20; i++) {
      const t = (i / 20) * 6.283;
      const p = m(0.5 + Math.cos(t) * r * 2.4, z + Math.sin(t) * r);
      if (i) ctx.lineTo(...p); else ctx.moveTo(...p);
    }
    ctx.closePath();
  };
  ctx.save();
  if (k.mode === 'glow') { ctx.shadowColor = 'rgba(255,190,90,0.9)'; ctx.shadowBlur = k.tw * 0.1; }
  ring(0.125);
  ctx.fillStyle = k.mode === 'glow' ? '#ffe2a0' : '#525d88';
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#1a1c38';
  ctx.lineWidth = Math.max(0.6, k.tw * 0.017);
  ctx.stroke();
  for (const [t, l] of [[hour, 0.07], [hour * 12, 0.1]]) {
    ctx.beginPath();
    ctx.moveTo(...m(0.5, z));
    ctx.lineTo(...m(0.5 + Math.sin(t) * l * 2.4, z + Math.cos(t) * l));
    ctx.stroke();
  }
}

export function standing(k, base) { draw[TILE_KEYS[base]]?.(k); }
