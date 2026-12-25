/* What the scripts that make the pictures share. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

/** Linear light to an 8-bit colour value, and back. */
export const encode = (v) => 255 * (v <= 0.0031308 ? Math.max(v, 0) * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
export const decode = (c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);

/** Bright light bends towards white from `knee` up, instead of being cut off. */
export const soften = (v, knee) => (v < knee ? Math.max(v, 0) : knee + (1 - knee) * (1 - Math.exp(-(v - knee) / (1 - knee))));

/** Opens Chrome with draw.js ready. Vulkan, because Direct3D hangs on the larger drawings. */
export async function openChrome() {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage();
  await page.addScriptTag({ path: fileURLToPath(new URL('./draw.js', import.meta.url)) });
  const read = (url) => readFileSync(url, 'utf8').replaceAll('\r', '');
  return {
    close: () => browser.close(),
    /** See `paint` in draw.js. */
    async paint(url, width, height, settings) {
      return Buffer.from(await page.evaluate((args) => paint(...args), [read(url), width, height, settings]), 'base64');
    },
    /** See `trace` in draw.js. Four numbers a pixel: red, green, blue and coverage. */
    async trace(url, width, height, samples, options) {
      const bytes = Buffer.from(await page.evaluate((args) => trace(...args), [read(url), width, height, samples, options]), 'base64');
      return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
    },
  };
}
