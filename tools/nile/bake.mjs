/* Makes the feluccas that carry the skills, each with its reflection, and the wake they leave on the water.
   Setup: npm install --no-save playwright-core
   Run:   node tools/nile/bake.mjs [output folder/] [samples]   (writes to src/assets/nile/) */
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { encode, openChrome, soften } from '../chrome.mjs';

const folder = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL('../../src/assets/nile', import.meta.url));
const samples = Number(process.argv[3] ?? 64);
const PAINTS = {
  red: { HULL: 'vec3(.80,.74,.62)', BAND: 'vec3(.46,.11,.045)', ROBE: 'vec3(.30,.34,.20)' },
  wood: { HULL: 'vec3(.20,.095,.04)', BAND: 'vec3(.80,.66,.40)', ROBE: 'vec3(.78,.72,.60)' },
  green: { HULL: 'vec3(.80,.74,.62)', BAND: 'vec3(.045,.24,.15)', ROBE: 'vec3(.45,.13,.06)' },
  ochre: { HULL: 'vec3(.70,.40,.10)', BAND: 'vec3(.36,.075,.035)', ROBE: 'vec3(.78,.72,.60)' },
};
const size = 960; // the boat is drawn in a square, with room for the reflection under it
const full = size + 190;
const FOAM = [250, 240, 214];
const DEEP = [8, 34, 28];

const mix = (a, b, t) => a.map((v, k) => v * (1 - t) + b[k] * t);
const step = (from, to, x) => { const t = Math.max(0, Math.min(1, (x - from) / (to - from))); return t * t * (3 - 2 * t); };
const uneven = (x) => Math.sin(x * 0.071) * 0.5 + Math.sin(x * 0.173 + 1.3) * 0.3 + Math.sin(x * 0.41 + 4) * 0.2;
/** Smooth noise between 0 and 1. */
const noise = (x, y) => {
  const dot = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
  const i = Math.floor(x), j = Math.floor(y), u = step(0, 1, x - i), v = step(0, 1, y - j);
  return (dot(i, j) * (1 - u) + dot(i + 1, j) * u) * (1 - v) + (dot(i, j + 1) * (1 - u) + dot(i + 1, j + 1) * u) * v;
};
const save = (pixels, width, height, to, file, quality) =>
  sharp(pixels, { raw: { width, height, channels: 4 } }).resize(to).webp({ quality, alphaQuality: 90, effort: 6 }).toFile(`${folder}/${file}.webp`);

/** Puts the boat on the water. The reflection is the picture upside down, squashed and broken up by ripples. */
function float(light) {
  const picture = Buffer.alloc(size * full * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const from = ((size - 1 - y) * size + x) * 4;
      const cover = light[from + 3];
      if (cover > 0) picture.set([0, 1, 2].map((k) => Math.min(255, encode(soften((light[from + k] / cover) * 0.8, 0.62)))), (y * size + x) * 4);
      picture[(y * size + x) * 4 + 3] = Math.round(cover * 255);
    }
  }
  const boat = Buffer.from(picture);
  const lowest = Array.from({ length: size }, (_, x) => {
    for (let y = size - 1; y > 600; y--) if (boat[(y * size + x) * 4 + 3] > 128) return y;
    return -1;
  });
  // the bow hangs over the water: from where the hull leaves it, the waterline carries on level
  let bow = size / 2;
  while (lowest[bow + 14] > lowest[bow] - 9) bow++;
  const stern = lowest.findIndex((y) => y > 0);
  const waterline = lowest.map((y, x) => (x > bow ? lowest[bow] : y));

  for (let x = stern; x < size; x++) {
    const wet = x <= bow + 3;
    for (let down = 0; waterline[x] + 1 + down < full; down++) {
      const to = ((waterline[x] + 1 + down) * size + x) * 4;
      if (picture[to + 3] > 8) continue;
      const ripple = (3 + down * 0.09) * Math.sin(down * 0.16 + Math.sin(x * 0.012) * 2) + (1 + down * 0.05) * Math.sin(down * 0.43 + x * 0.02);
      const column = Math.max(0, Math.min(size - 1, Math.round(x + ripple)));
      const row = Math.round(waterline[column] - down / 0.42);
      const from = (row * size + column) * 4;
      const [r, g, b, a] = waterline[column] < 0 || row < 0 ? [0, 0, 0, 0] : boat.subarray(from, from + 4);
      const mirrored = (a / 255) * 0.5 * Math.max(0, 1 - down / 185) ** 1.3 * (0.78 + 0.22 * Math.sin(down * 0.16 + x * 0.004));
      let colour = [r * 0.62 + 6, g * 0.72 + 18, b * 0.62 + 14];

      // dark water right under the hull, and foam where they meet, thickest at the bow
      const dark = wet ? Math.exp(-down / 9) * 0.55 * (1 - mirrored) : 0;
      let alpha = mirrored + dark;
      if (alpha > 0) colour = mix(colour, DEEP, dark / alpha);
      const wave = Math.exp(-Math.abs(bow - 6 - x) / 34);
      const reach = (2.4 + 5.5 * wave) * step(bow + 16, bow - 4, x);
      const foam = reach > 0 ? Math.max(0, 1 - Math.abs(down - 2.5 - 2.2 * uneven(x) - 2 * wave) / reach) * (0.45 + 0.4 * uneven(x * 1.7 + 9) + 0.5 * wave) : 0;
      if (foam > 0) {
        colour = mix(colour, FOAM, Math.min(1, foam));
        alpha = alpha * (1 - Math.min(1, foam)) + Math.min(1, foam);
      }
      picture.set([...colour, Math.round(Math.min(1, alpha) * 255)], to);
    }
  }
  return picture;
}

/** The wake: two lines of small waves that spread from the bow, and churned water behind the stern. */
function drawWake() {
  const width = 1100, height = 180, hull = 385, start = width - 22;
  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const along = (start - x) / hull; // boat lengths behind the bow
      if (along < 0) continue;
      const across = Math.abs(y - height / 2) / (hull * 0.3);
      const side = y < height / 2 ? 0 : 40;
      const crest = 0.125 * (1 - Math.exp(-along * 5)) + 0.125 * along;
      const off = across - crest + (noise(along * 6 + side, 3) - 0.5) * 0.05;
      const thick = 0.02 + 0.014 * along;
      const broken = step(0.3, 0.72, noise(along * 15 - off * 26 + side, across * 9)) * (0.55 + 0.45 * Math.sin((along * 6.5 - off * 8) * Math.PI * 2));
      const fade = Math.exp(-along / 0.95) * step(2.75, 1.7, along);
      let foam = Math.exp(-((off / thick) ** 2)) * Math.max(0, broken) * fade * 0.95;
      const trough = Math.exp(-(((off + thick * 1.9) / (thick * 1.3)) ** 2)) * fade * 0.42;

      const behind = along - 0.97;
      if (behind > 0) {
        const churn = noise(along * 13, across * 34 + side) * 0.62 + noise(along * 31, across * 70 + side) * 0.38;
        const inside = step(0.105 + 0.05 * behind, 0.03, across);
        foam = Math.max(foam, inside * step(0.36 + 0.24 * behind, 0.7 + 0.12 * behind, churn) * Math.exp(-behind / 0.6) * 0.8);
      }
      const alpha = foam + trough * (1 - foam);
      if (alpha > 0.004) pixels.set([...mix(DEEP, FOAM, foam / alpha), Math.round(Math.min(1, alpha) * 255)], (y * width + x) * 4);
    }
  }
  return save(pixels, width, height, 820, 'wake', 80);
}

await drawWake();
const chrome = await openChrome();
for (const [name, defines] of Object.entries(PAINTS)) {
  const light = await chrome.trace(new URL('./felucca.glsl', import.meta.url), size, size, samples, { defines });
  await save(float(light), size, full, 760, `felucca-${name}`, 86);
}
await chrome.close();
