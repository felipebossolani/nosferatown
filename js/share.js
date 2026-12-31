// Finished-town images, signed, in two shapes.
import { Stage } from './stage.js';
import { t } from './i18n.js';

export const SHAPES = { wide: [1200, 675], tall: [1080, 1350] };
const X_MARK = new Path2D('M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z');

export function sign(ctx, x, y, size, align = 'right') {
  const name = '@felipebossolani';
  ctx.font = `700 ${size}px "Alegreya Sans", sans-serif`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const width = ctx.measureText(name).width + size * 1.25;
  const left = align === 'right' ? x - width : x;
  ctx.fillStyle = '#e8edff';
  ctx.save();
  ctx.translate(left, y - size * 0.82);
  ctx.scale(size / 25, size / 25);
  ctx.fill(X_MARK);
  ctx.restore();
  ctx.fillText(name, left + size * 1.25, y);
}

export async function townImage(shape, variants, plan, seed, seedText) {
  const [W, H] = SHAPES[shape];
  await document.fonts.ready;
  const canvas = document.createElement('canvas');
  const stage = new Stage(canvas, variants);
  const tall = shape === 'tall';
  stage.setPlan(plan, seed);
  stage.resize(W, H, 1, tall ? { top: 250, bottom: 190, side: 16 } : { top: 34, bottom: 40, side: 20 });
  stage.render(plan.end + 60000, 61300);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#eef1ff';
  const m = tall ? 64 : 44;
  ctx.font = `500 ${tall ? 112 : 68}px "Grenze Gotisch", serif`;
  ctx.fillText('Nosferatown', m, tall ? 150 : 88);
  ctx.font = `500 ${tall ? 38 : 26}px "Alegreya Sans", sans-serif`;
  ctx.fillStyle = '#ffd980';
  ctx.fillText(t('share.seed', { seed: seedText }), m, H - (tall ? 64 : 40));
  sign(ctx, W - m, H - (tall ? 64 : 40), tall ? 38 : 26);
  return new Promise((done) => canvas.toBlob(done, 'image/png'));
}
