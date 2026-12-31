// Seeds, edits and links. An edit is 12 bits (tool and cell), written as two URL-safe characters.
import { SIZES } from './engine.js';

const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const SEED_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const MAX_LINK = 1500;

export function randomSeed() {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return [...bytes].map((b) => SEED_LETTERS[b % SEED_LETTERS.length]).join('');
}

export function cleanSeed(text) {
  return String(text ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
}

export function packEdits(edits) {
  return edits.map(({ what, cell }) => {
    const n = what * 256 + cell;
    return DIGITS[n >> 6] + DIGITS[n & 63];
  }).join('');
}

export function unpackEdits(text, cells) {
  const out = [];
  for (let i = 0; i + 1 < (text ?? '').length; i += 2) {
    const [a, b] = [DIGITS.indexOf(text[i]), DIGITS.indexOf(text[i + 1])];
    const n = a * 64 + b;
    if (a < 0 || b < 0 || n >> 8 > 4 || (n & 255) >= cells) return out;
    out.push({ what: n >> 8, cell: n & 255 });
  }
  return out;
}

export function readLink(search) {
  const q = new URLSearchParams(search);
  const size = SIZES[q.get('size')] ? q.get('size') : null;
  return { seed: cleanSeed(q.get('seed')), size, edits: q.get('edits') ?? '', record: q.get('record') === '1' };
}

// `complete` is false when the edits did not fit and were left out.
export function makeLink(base, { seed, size, edits, lang }) {
  const build = (packed) => {
    const q = new URLSearchParams({ seed, size });
    if (packed) q.set('edits', packed);
    q.set('lang', lang);
    return `${base}?${q}`;
  };
  const full = build(packEdits(edits));
  return full.length <= MAX_LINK ? { url: full, complete: true } : { url: build(''), complete: false };
}
