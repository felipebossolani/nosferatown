// Screenshots for review, kept out of git in shots/.
// Usage: node tools/shoot.mjs <name> <query> <WxH[@dpr]> <ms|end>...
import { mkdir } from 'node:fs/promises';
import { serve } from './serve.mjs';
import { launch } from './browser.mjs';

const [name, query, view, ...times] = process.argv.slice(2);
const [, width, height, dpr = '1'] = view.match(/(\d+)x(\d+)(?:@(\d))?/);
await mkdir(new URL('../shots/', import.meta.url), { recursive: true });
const server = await serve();
const browser = await launch();
try {
  const page = await browser.page({ width: +width, height: +height, dpr: +dpr, touch: +width < 700 });
  await page.goto(`http://127.0.0.1:${server.address().port}/?${query}`);
  await page.until('!!window.nosferatown?.state.plan');
  for (const time of times) {
    const at = time === 'end' ? 'nosferatown.state.plan.end + 1200' : time;
    await page.evaluate(`nosferatown.seek(${at})`);
    await new Promise((r) => setTimeout(r, 500));
    await page.shot(new URL(`../shots/${name}-${time}.png`, import.meta.url).pathname);
  }
  if (page.problems.length) console.log('problems:', page.problems);
  console.log('compute ms:', await page.evaluate('document.body.dataset.computeMs'));
} finally {
  await browser.close();
  server.close();
}
