import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { TILE_KEYS } from '../js/tiles.js';
import { REFUSAL } from '../js/engine.js';
import { firstLang } from '../js/i18n.js';
import { makeLink, packEdits, readLink, unpackEdits, MAX_LINK } from '../js/link.js';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const [en, pt, es] = await Promise.all(['en', 'pt-BR', 'es'].map(async (l) => JSON.parse(await read(`i18n/${l}.json`))));

test('every language has the same keys and placeholders', () => {
  for (const other of [pt, es]) {
    assert.deepEqual(Object.keys(other).sort(), Object.keys(en).sort());
    for (const key of Object.keys(en)) {
      assert.ok(other[key].trim(), key);
      assert.deepEqual((other[key].match(/\{\w+\}/g) ?? []).sort(), (en[key].match(/\{\w+\}/g) ?? []).sort(), key);
    }
  }
});

test('every key used by the page exists', async () => {
  const files = ['index.html', ...(await readdir(new URL('../js/', import.meta.url))).map((f) => `js/${f}`)];
  const used = new Set([...TILE_KEYS.map((k) => `tile.${k}`), ...Object.values(REFUSAL).map((k) => `refuse.${k}`)]);
  for (const file of files) {
    for (const [, key] of (await read(file)).matchAll(/['"]((?:meta|app|tools?|play|status|refuse|error|share|dialog|about|credits)\.[a-z_]+)['"]/g)) used.add(key);
  }
  for (const key of used) assert.ok(key in en, `missing: ${key}`);
});

test('names and signatures are kept', () => {
  for (const [words, by, credit] of [[en, 'by', 'Created by Felipe Bossolani'], [pt, 'por', 'Criado por Felipe Bossolani'], [es, 'por', 'Creado por Felipe Bossolani']]) {
    assert.ok(words['share.text'].endsWith(` ${by} @felipebossolani`));
    assert.equal(words['credits.by'], credit);
    assert.ok(words['meta.title'].includes('Nosferatown'));
  }
});

test('language is chosen by link, then saved choice, then browser, then English', () => {
  assert.equal(firstLang('es', 'pt-BR', ['en-US']), 'es');
  assert.equal(firstLang(null, 'pt-BR', ['en-US']), 'pt-BR');
  assert.equal(firstLang('xx', null, ['fr', 'pt-PT']), 'pt-BR');
  assert.equal(firstLang(null, null, ['ja']), 'en');
});

test('links carry the seed, board size, edits and language', () => {
  const edits = [{ what: 0, cell: 0 }, { what: 4, cell: 255 }, { what: 2, cell: 77 }];
  const { url, complete } = makeLink('https://example.test/', { seed: 'FOG', size: '16x16', edits, lang: 'pt-BR' });
  assert.ok(complete);
  const back = readLink(new URL(url).search);
  assert.equal(back.seed, 'FOG');
  assert.equal(back.size, '16x16');
  assert.deepEqual(unpackEdits(back.edits, 256), edits);
  assert.equal(new URL(url).searchParams.get('lang'), 'pt-BR');
});

test('a link that would be too long keeps the seed and says it is incomplete', () => {
  const edits = Array.from({ length: 900 }, (_, i) => ({ what: 1, cell: i % 256 }));
  const { url, complete } = makeLink('https://example.test/', { seed: 'FOG', size: '16x16', edits, lang: 'en' });
  assert.equal(complete, false);
  assert.ok(url.length <= MAX_LINK && !url.includes('edits'));
});

test('damaged edits in a link are ignored', () => {
  assert.deepEqual(unpackEdits('!!', 256), []);
  assert.deepEqual(unpackEdits('_', 256), []);
  assert.deepEqual(unpackEdits(packEdits([{ what: 1, cell: 200 }]), 160), []);
});
