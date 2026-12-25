/* Makes the clouds, the dunes on the horizon and the far pyramids of the first screen. The pyramids are pictures of
   their own, so the page can put them where the name leaves room. They are the hero's own pyramid, small and hazy.
   Setup: npm install --no-save playwright-core
   Run:   node tools/sky/bake.mjs [output folder/]   (replaces the pictures in src/assets/hero) */
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { openChrome } from '../chrome.mjs';

const hero = fileURLToPath(new URL('../../src/assets/hero/', import.meta.url));
const output = process.argv[2] ?? hero;
const width = 2800;
const height = 520;
const HAZE = [246, 213, 150];

const chrome = await openChrome();
const clouds = new URL('./clouds.glsl', import.meta.url);
const high = await chrome.paint(clouds, 2000, 460, { kind: 0 });
const low = await chrome.paint(clouds, 2000, 420, { kind: 1 });
const desert = await chrome.paint(new URL('./dunes.glsl', import.meta.url), width, height);
await chrome.close();

/* Clouds are soft, so a small picture is enough. Blurred across its own seam as well, so that it still repeats. */
async function cloud(picture) {
  const { width, height } = await sharp(picture).metadata();
  const row = [0, 1, 2].map((i) => ({ input: picture, left: i * width, top: 0 }));
  const tiled = await sharp({ create: { width: width * 3, height, channels: 4, background: '#0000' } }).composite(row).png().toBuffer();
  const soft = await sharp(tiled).blur(7).png().toBuffer();
  const one = await sharp(soft).extract({ left: width, top: 0, width, height }).png().toBuffer();
  return sharp(one).resize(900).webp({ quality: 60, effort: 6 });
}

/* the dunes fade out towards the page's own sand */
const { data: dunes, info: raw } = await sharp(desert).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
for (let y = 0; y < height; y++) {
  const t = Math.max(0, Math.min(1, (y / height - 0.42) / 0.56));
  for (let x = 0; x < width; x++) dunes[(y * width + x) * 4 + 3] *= 1 - t * t * (3 - 2 * t);
}

/** The hero's pyramid far away, `size` pixels wide. Its foot is cut off: the dunes hide it. */
const pyramid = await sharp(`${hero}pyramid.webp`).extract({ left: 440, top: 100, width: 1150, height: 650 }).toBuffer();
async function farPyramid(size, haze) {
  const { data, info } = await sharp(pyramid).resize(size).raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) HAZE.forEach((colour, k) => (data[i + k] += (colour - data[i + k]) * haze));
  return { input: await sharp(data, { raw: info }).png().toBuffer(), width: info.width, height: info.height };
}
/** Pyramids side by side on the same ground, each `left` pixels from the edge. The nearest comes last. */
function group(pyramids) {
  const width = Math.max(...pyramids.map((one) => one.left + one.width));
  const height = Math.max(...pyramids.map((one) => one.height));
  const placed = pyramids.map(({ input, left, height: tall }) => ({ input, left, top: height - tall }));
  return sharp({ create: { width, height, channels: 4, background: '#0000' } }).composite(placed).webp({ quality: 84, alphaQuality: 90, effort: 6 });
}
const east = group([{ ...(await farPyramid(400, 0.5)), left: 590 }, { ...(await farPyramid(660, 0.4)), left: 0 }]);
const west = group([{ ...(await farPyramid(420, 0.5)), left: 0 }]);

await Promise.all([
  (await cloud(high)).toFile(`${output}clouds-high.webp`),
  (await cloud(low)).toFile(`${output}clouds-low.webp`),
  sharp(dunes, { raw }).webp({ quality: 82, alphaQuality: 85, effort: 6 }).toFile(`${output}horizon.webp`),
  east.toFile(`${output}far-east.webp`),
  west.toFile(`${output}far-west.webp`),
]);
