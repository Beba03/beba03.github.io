/* Makes the sand of the page: a picture of real grains, and the soft unevenness of the ground. Both repeat without a seam.
   Run: node tools/sand/bake.mjs [output folder/]   (replaces the pictures in src/assets/desert) */
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const output = process.argv[2] ?? fileURLToPath(new URL('../../src/assets/desert/', import.meta.url));

/** The same "random" numbers on every run, so the pictures only change when this file does. */
function random(seed) {
  let s = seed;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

await Promise.all([grains(), unevenness()]);

/** Grains seen from above: each is a small tilted ellipsoid, stacked, lit by a low sun, with its own shadow. */
async function grains() {
  const SHOWN = 512; // size on the page, in CSS pixels
  const SAVED = 640; // size of the picture
  const DETAIL = 4; // drawn this many times larger, then averaged
  const GRAIN = 1.9; // usual width of a grain, in CSS pixels
  const LAYERS = 3.2;
  const CONTRAST = 0.33;
  const GROUND = [234, 184, 94]; // --sand
  const SUN = [-0.62, -0.55, 0.56];
  const COLOURS = [
    // share, colour
    [0.34, [245, 205, 118]],
    [0.3, [226, 166, 74]],
    [0.16, [252, 228, 166]],
    [0.11, [198, 130, 52]],
    [0.05, [150, 92, 40]],
    [0.03, [255, 246, 222]],
    [0.01, [84, 54, 30]],
  ];
  const size = SAVED * DETAIL;
  const px = size / SHOWN;
  const wrap = (v) => ((v % size) + size) % size;
  const rnd = random(7);
  for (let i = 0; i < 20; i++) rnd(); // the first few numbers are too alike

  const heights = new Float32Array(size * size).fill(-1);
  const slopeX = new Float32Array(size * size);
  const slopeY = new Float32Array(size * size);
  const owner = new Int32Array(size * size).fill(-1);
  const colours = [];
  const count = Math.round((SHOWN / GRAIN) ** 2 * LAYERS);
  for (let g = 0; g < count; g++) {
    let pick = rnd();
    const [, colour] = COLOURS.find(([share]) => (pick -= share) < 0) ?? COLOURS[0];
    const brightness = 0.92 + 0.16 * rnd();
    colours.push(colour.map((v) => v * brightness));

    const radius = (GRAIN * (0.62 + 0.75 * rnd() ** 1.6) * px) / 2;
    const long = radius * (1 + 0.35 * rnd());
    const short = radius * (1 - 0.25 * rnd());
    const turn = rnd() * 6.283;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const [cx, cy] = [Math.round(rnd() * size), Math.round(rnd() * size)];
    const base = (g / count) * GRAIN * px * 0.55 + rnd() * GRAIN * px * 0.35;
    const [tiltX, tiltY] = [(rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.7];
    const reach = Math.ceil(long);
    for (let y = -reach; y <= reach; y++) {
      for (let x = -reach; x <= reach; x++) {
        const u = (x * cos + y * sin) / long;
        const v = (-x * sin + y * cos) / short;
        const q = Math.abs(u) ** 2.5 + Math.abs(v) ** 2.5;
        if (q >= 1) continue;
        const z = base + Math.sqrt(1 - q) * radius * 0.8 + tiltX * x * 0.3 + tiltY * y * 0.3;
        const i = wrap(cy + y) * size + wrap(cx + x);
        if (z <= heights[i]) continue;
        heights[i] = z;
        owner[i] = g;
        const steep = 0.9 / Math.sqrt(1 - q + 0.08);
        const gx = (u / long) * radius * steep;
        const gy = (v / short) * radius * steep;
        slopeX[i] = gx * cos - gy * sin - tiltX * 0.6;
        slopeY[i] = gx * sin + gy * cos - tiltY * 0.6;
      }
    }
  }

  const sum = new Float32Array(SAVED * SAVED * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      if (owner[i] < 0) continue;
      const unit = 1 / Math.hypot(slopeX[i], slopeY[i], 1);
      const facing = Math.max(0, (slopeX[i] * SUN[0] + slopeY[i] * SUN[1] + SUN[2]) * unit);
      let sunlit = 1;
      for (let k = 1; k <= 7; k++) {
        const step = k * GRAIN * px * 0.16;
        const towards = wrap(y + Math.round((SUN[1] * step) / 0.83)) * size + wrap(x + Math.round((SUN[0] * step) / 0.83));
        const above = heights[towards] - (heights[i] + step * 0.675);
        if (above > 0) sunlit = Math.min(sunlit, 1 - Math.min(1, above / (GRAIN * px * 0.12)));
      }
      const glint = Math.max(0, (-0.33 * slopeX[i] - 0.3 * slopeY[i] + 0.9) * unit) ** 60 * 0.35 * sunlit;
      const light = 0.42 + 0.92 * facing * (0.25 + 0.75 * sunlit);
      const to = (Math.floor(y / DETAIL) * SAVED + Math.floor(x / DETAIL)) * 3;
      for (let k = 0; k < 3; k++) sum[to + k] += colours[owner[i]][k] * light + 255 * glint;
    }
  }

  // bring the average to the page's sand colour
  const mean = [0, 0, 0];
  for (let i = 0; i < sum.length; i++) {
    sum[i] /= DETAIL * DETAIL;
    mean[i % 3] += sum[i] / (SAVED * SAVED);
  }
  const picture = Buffer.from(
    Uint8Array.from(sum, (v, i) => {
      const ground = GROUND[i % 3];
      return Math.max(0, Math.min(255, ground + ((v * ground) / mean[i % 3] - ground) * CONTRAST));
    }),
  );
  await sharp(picture, { raw: { width: SAVED, height: SAVED, channels: 3 } })
    .avif({ quality: 48, effort: 7 })
    .toFile(`${output}sand.avif`);
}

/** Broad, faint light and shade, lit from the same side as the grains. */
async function unevenness() {
  const size = 200;
  const rnd = random(11);
  const waves = [];
  for (let i = 0; i < 46; i++) {
    const [kx, ky] = [Math.round((rnd() - 0.5) * 13), Math.round((rnd() - 0.5) * 13)];
    const pace = Math.hypot(kx, ky);
    if (pace >= 1.5) waves.push({ kx, ky, start: rnd() * 6.283, strength: 1 / pace ** 1.25 });
  }
  const height = (x, y) =>
    waves.reduce((sum, { kx, ky, start, strength }) => sum + strength * Math.sin((6.2832 * (kx * x + ky * y)) / size + start), 0);
  const slopes = Array.from({ length: size * size }, (_, i) => {
    const [x, y] = [i % size, Math.floor(i / size)];
    return (height(x + 1, y) - height(x - 1, y)) * 0.62 + (height(x, y + 1) - height(x, y - 1)) * 0.55;
  });
  const usual = Math.sqrt(slopes.reduce((sum, v) => sum + v * v, 0) / slopes.length);

  const picture = Buffer.alloc(size * size * 4);
  slopes.forEach((slope, i) => {
    const alpha = Math.min(0.16, Math.abs(slope / usual) * 0.042);
    picture.set(slope > 0 ? [255, 238, 190, Math.round(alpha * 1.15 * 255)] : [92, 52, 12, Math.round(alpha * 255)], i * 4);
  });
  await sharp(picture, { raw: { width: size, height: size, channels: 4 } })
    .webp({ quality: 80, alphaQuality: 90 })
    .toFile(`${output}ground.webp`);
}
