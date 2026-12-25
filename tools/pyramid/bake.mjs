/* Makes the pyramid of the first screen, with its own see-through shadow.
   Setup:   npm install --no-save playwright-core
   Preview: node tools/pyramid/bake.mjs preview   (about 15 seconds, saved next to this file)
   Final:   node tools/pyramid/bake.mjs           (a few minutes, replaces the picture in src/assets/hero) */
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { decode, encode, openChrome, soften } from '../chrome.mjs';

const preview = process.argv[2] === 'preview';
const [width, height, samples, smooth] = preview ? [900, 495, 40, 2] : [2200, 1210, 130, 3];
const output = fileURLToPath(new URL(preview ? './preview-pyramid.webp' : '../../src/assets/hero/pyramid.webp', import.meta.url));
const GROUND = [0xea, 0xb8, 0x5e].map(decode); // the page's sand colour, --sand
const RGB = [0, 1, 2];

/* draw */
const drawing = new URL('./pyramid.glsl', import.meta.url);
const chrome = await openChrome();
const defines = { BGL: GROUND.map((v) => v.toFixed(4)).join() };
const trace = (mode, count, w = width, h = height) => chrome.trace(drawing, w, h, count, { mode, defines });
const stone = await trace(0, samples);
const ground = await trace(1, Math.max(24, Math.round(samples * 0.4)));
const openGround = await trace(2, 512, 32, 32);
await chrome.close();

/* how much light reaches the ground, compared with open ground */
const daylight = RGB.map((k) => openGround.reduce((sum, v, i) => (i % 4 === k ? sum + v : sum), 0) / 1024);
const exposure = RGB.reduce((sum, k) => sum + GROUND[k] / daylight[k], 0) / 3;
let groundLight = new Float32Array(width * height * 3).fill(1);
for (let i = 0; i < width * height; i++) {
  const [p, a] = [i * 4, i * 4 + 3];
  if (ground[a] > 0.5 && stone[a] < 0.5) for (const k of RGB) groundLight[i * 3 + k] = ground[p + k] / ground[a] / daylight[k];
}
groundLight = blur(groundLight, smooth + 2);

/* the picture */
const picture = Buffer.alloc(width * height * 4);
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const i = (height - 1 - y) * width + x;
    const cover = stone[i * 4 + 3];
    const lit = RGB.map((k) => (cover > 0 ? soften((stone[i * 4 + k] / cover) * exposure, 0.7) : 0));
    put((y * width + x) * 4, lit, cover, shadow(i), towardsEdges(x, y));
  }
}
await sharp(picture, { raw: { width, height, channels: 4 } }).webp({ quality: 93, alphaQuality: 95, effort: 6 }).toFile(output);

/** Lost light as a dark, see-through tint that gives the right colour over the sand. Differences under 2% are noise. */
function shadow(i) {
  const left = RGB.map((k) => encode(GROUND[k] * Math.min(1, Math.min(1, groundLight[i * 3 + k]) / 0.98)) / Math.max(encode(GROUND[k]), 1));
  const least = Math.min(...left);
  const alpha = 1 - least;
  return alpha < 0.003 ? [0, 0, 0, 0] : [...RGB.map((k) => (encode(GROUND[k]) * (left[k] - least)) / alpha), alpha];
}

/** Writes one pixel: the object, over its shadow. */
function put(at, colour, cover, [r, g, b, a], fade) {
  const shade = cover > 0.999 ? 0 : a * fade;
  const alpha = cover + (1 - cover) * shade;
  RGB.forEach((k) => {
    const mixed = (encode(colour[k]) * cover + [r, g, b][k] * (1 - cover) * shade) / alpha;
    picture[at + k] = alpha > 0 ? Math.max(0, Math.min(255, mixed)) : 0;
  });
  picture[at + 3] = Math.round(alpha * 255);
}

/** 1 in the middle, 0 at the left, right and lower edges, so no shadow is cut off. */
function towardsEdges(x, y) {
  const ease = (v) => {
    const t = Math.min(1, Math.max(0, v));
    return t * t * (3 - 2 * t);
  };
  return ease((width - x) / (width * 0.12)) * ease(x / (width * 0.05)) * ease((height - y) / (height * 0.06));
}

function blur(source, reach) {
  const weights = Array.from({ length: 2 * reach + 1 }, (_, i) => Math.exp(-((i - reach) ** 2) / (reach * reach * 0.5)));
  const total = weights.reduce((a, b) => a + b, 0);
  let from = source;
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    const to = new Float32Array(from.length);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        for (const k of RGB) {
          let sum = 0;
          for (let i = -reach; i <= reach; i++) {
            const nx = Math.min(width - 1, Math.max(0, x + i * dx));
            const ny = Math.min(height - 1, Math.max(0, y + i * dy));
            sum += from[(ny * width + nx) * 3 + k] * weights[i + reach];
          }
          to[(y * width + x) * 3 + k] = sum / total;
        }
      }
    }
    from = to;
  }
  return from;
}
