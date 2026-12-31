// Draws og.png, the signed link preview, with the page's own share image: node tools/card.mjs [seed]
import { writeFile } from 'node:fs/promises';
import { serve } from './serve.mjs';
import { launch } from './browser.mjs';

const seed = process.argv[2] ?? 'BELL';
const server = await serve();
const browser = await launch();
try {
  const page = await browser.page();
  await page.goto(`http://127.0.0.1:${server.address().port}/?seed=${seed}&size=16x16&lang=en`);
  await page.until('!!window.nosferatown?.state.plan');
  await page.evaluate('nosferatown.seek(nosferatown.state.plan.end + 900)');
  await page.evaluate('document.querySelector("#share").click()');
  await page.until('!!document.querySelector("#preview").src');
  const data = await page.evaluate(`(async () => {
    const bytes = new Uint8Array(await (await fetch(document.querySelector('#preview').src)).arrayBuffer());
    return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
  })()`);
  await writeFile(new URL('../og.png', import.meta.url), Buffer.from(data, 'base64'));
} finally {
  await browser.close();
  server.close();
}
