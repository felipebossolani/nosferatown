// The real page in headless Chrome.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/browser.mjs';

let server;
let browser;
let base;
before(async () => {
  server = await serve();
  browser = await launch();
  base = `http://127.0.0.1:${server.address().port}/`;
});
after(async () => { await browser?.close(); server?.close(); });

async function open(query, options) {
  const page = await browser.page(options);
  await page.goto(`${base}?${query}`);
  await page.until('!!window.nosferatown?.state.plan && document.fonts.status === "loaded"');
  return page;
}

// Text that is cut, spills out of its box, or leaves the screen.
const OVERFLOW = `(() => {
  const bad = [];
  for (const el of document.querySelectorAll('h1, h2, p, a, button, span')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !el.textContent.trim() || getComputedStyle(el).visibility === 'hidden') continue;
    const name = (el.id || el.dataset.text || el.dataset.rich || el.tagName) + ': ' + el.textContent.trim().slice(0, 40);
    if (r.left < -0.5 || r.right > innerWidth + 0.5) bad.push('off screen ' + name);
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') bad.push('cut ' + name);
    const box = el.parentElement.getBoundingClientRect();
    if (el.tagName === 'SPAN' && (r.left < box.left - 0.5 || r.right > box.right + 0.5)) bad.push('spills ' + name);
  }
  if (document.documentElement.scrollWidth > innerWidth) bad.push('page scrolls sideways');
  const tools = document.querySelector('.tools').getBoundingClientRect();
  const play = document.querySelector('.play').getBoundingClientRect();
  for (const [n, r] of [['tools', tools], ['play', play]]) if (r.left < 0 || r.right > innerWidth) bad.push(n + ' bar off screen');
  const name = document.querySelector('h1').getBoundingClientRect();
  const corner = document.querySelector('.corner').getBoundingClientRect();
  if (name.right > corner.left && name.bottom > corner.top && name.top < corner.bottom) bad.push('title meets corner');
  return bad;
})()`;

for (const lang of ['en', 'pt-BR', 'es']) {
  test(`nothing overflows at 360 px in ${lang}`, async () => {
    const page = await open(`seed=FOG&lang=${lang}`, { width: 360, height: 740, touch: true });
    assert.equal(await page.evaluate('document.documentElement.lang'), lang);
    assert.deepEqual(await page.evaluate(OVERFLOW), []);
    await page.evaluate('document.querySelector("#about").click()');
    assert.deepEqual(await page.evaluate(OVERFLOW), []);
    await page.evaluate('document.querySelector("#about-panel").close(); document.querySelector("#share").click()');
    await page.evaluate('document.querySelector("#share-note").hidden = false');
    assert.deepEqual(await page.evaluate(OVERFLOW), []);
    const long = await page.evaluate(`(async () => {
      document.querySelector('#share-panel').close();
      const words = await (await fetch('i18n/${lang}.json')).json();
      const el = document.querySelector('#status');
      el.classList.add('show');
      const bad = [];
      for (const [key, text] of Object.entries(words)) {
        if (!/^(status|refuse|error)/.test(key)) continue;
        el.textContent = text;
        const r = el.getBoundingClientRect();
        if (r.left < 0 || r.right > innerWidth || el.scrollWidth > el.clientWidth + 1) bad.push(key);
        if (r.bottom > document.querySelector('.tools').getBoundingClientRect().top) bad.push(key + ' covers the tools');
      }
      return bad;
    })()`);
    assert.deepEqual(long, []);
    assert.deepEqual(page.problems, []);
    await page.close();
  });
}

test('credits are links with a comfortable touch target', async () => {
  const page = await open('seed=FOG&lang=en', { width: 390, height: 844, touch: true });
  const links = await page.evaluate(`[...document.querySelectorAll('footer a')].map((a) => {
    const r = a.getBoundingClientRect();
    return { href: a.href, rel: a.rel, target: a.target, w: r.width, h: r.height, bottom: r.bottom };
  })`);
  assert.deepEqual(new Set(links.map((l) => l.href)), new Set(['https://x.com/felipebossolani', 'https://github.com/felipebossolani']));
  for (const l of links) {
    assert.ok(l.w >= 44 && l.h >= 44, `${l.href} ${l.w}x${l.h}`);
    assert.equal(l.rel, 'noopener');
    assert.equal(l.target, '_blank');
    assert.ok(l.bottom <= 844);
  }
  await page.close();
});

test('a tap rebuilds, undo restores, and the link brings the edited town back', async () => {
  const page = await open('seed=FOG&size=16x16&lang=en', {});
  const cells = () => page.evaluate('Array.from(nosferatown.state.town.cells)');
  await page.evaluate('nosferatown.seek(nosferatown.state.plan.end + 1000)');
  const first = await cells();
  await page.click(430, 500);
  await page.until('nosferatown.state.edits.length === 1');
  const second = await cells();
  assert.notDeepEqual(second, first);
  await page.evaluate(`document.querySelector('[data-tool="tower"]').click()`);
  await page.click(760, 520);
  await page.until('nosferatown.state.edits.length === 2');
  const third = await cells();
  const url = await page.evaluate('location.href');
  assert.match(url, /seed=FOG&size=16x16&edits=[\w-]+&lang=en/);

  await page.evaluate(`document.querySelector('[data-lang="es"]').click()`);
  await page.until('document.documentElement.lang === "es"');
  assert.deepEqual(await cells(), third, 'language changed the town');

  const other = await browser.page({});
  await other.goto(url);
  await other.until('!!window.nosferatown?.state.plan');
  assert.deepEqual(await other.evaluate('Array.from(nosferatown.state.town.cells)'), third);
  await other.close();

  for (let k = await page.evaluate('nosferatown.state.edits.length'); k > 0; k--) await page.evaluate('document.querySelector("#undo").click()');
  assert.deepEqual(await cells(), first);
  assert.deepEqual(page.problems, []);
  await page.close();
});

test('an impossible request explains itself and changes nothing', async () => {
  const page = await open('seed=FOG&size=16x16&lang=en', {});
  await page.evaluate('nosferatown.seek(nosferatown.state.plan.end + 1000)');
  const result = await page.evaluate(`(async () => {
    const { state, stage } = nosferatown;
    const before = Array.from(state.town.cells).join();
    const cell = state.town.dist.indexOf(0);
    const [x, y] = stage.screen(cell % 16 + 0.5, Math.floor(cell / 16) + 0.5, 0.5);
    const canvas = document.querySelector('#town');
    canvas.setPointerCapture = () => {};
    for (const type of ['pointerdown', 'pointerup']) canvas.dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x / stage.dpr, clientY: y / stage.dpr }));
    await new Promise((r) => setTimeout(r, 300));
    return { same: before === Array.from(state.town.cells).join(), text: document.querySelector('#status').textContent, edits: state.edits.length };
  })()`);
  assert.deepEqual(result, { same: true, text: 'The cathedral stays where it is.', edits: 0 });
  await page.close();
});

test('recording mode shows only the town and a signature', async () => {
  const page = await open('seed=FOG&record=1', {});
  const seen = await page.evaluate(`[...document.querySelectorAll('.ui, #signature')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.textContent.trim())`);
  assert.deepEqual(seen, ['@felipebossolani']);
  await page.close();
});

test('share images are signed PNGs in both shapes', async () => {
  const page = await open('seed=FOG&size=16x16&lang=pt-BR', {});
  for (const [shape, size] of [['wide', [1200, 675]], ['tall', [1080, 1350]]]) {
    const got = await page.evaluate(`(async () => {
      const panel = document.querySelector('#share-panel');
      if (!panel.open) document.querySelector('#share').click();
      const img = document.querySelector('#preview');
      img.removeAttribute('src');
      document.querySelector('[data-shape="${shape}"]').click();
      while (!img.src || !img.complete || !img.naturalWidth) await new Promise((r) => setTimeout(r, 30));
      return [img.naturalWidth, img.naturalHeight];
    })()`);
    assert.deepEqual(got, size);
  }
  assert.deepEqual(page.problems, []);
  await page.close();
});

test('reduced motion builds without flicker', async () => {
  const page = await open('seed=FOG&lang=en', { calm: true });
  assert.equal(await page.evaluate('nosferatown.stage.calm'), true);
  await page.close();
});
