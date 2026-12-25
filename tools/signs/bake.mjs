/* Makes the hieroglyphs: the gold columns under the sand, the small mark with Mohamed's name in the top corner, and the
   signs that the big name on the first screen runs through before it settles.
   The signs come from Noto Sans Egyptian Hieroglyphs (SIL Open Font License).
   Setup: npm install --no-save opentype.js @fontsource/noto-sans-egyptian-hieroglyphs
   Run:   node tools/signs/bake.mjs [output folder/]   (replaces src/assets/desert/signs.webp, src/assets/name.svg and src/assets/hero/signs.svg) */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import opentype from 'opentype.js';
import sharp from 'sharp';

const output = process.argv[2];
const place = (name) => (output ? output + name.split('/').pop() : fileURLToPath(new URL(`../../src/assets/${name}`, import.meta.url)));

/** Each sign: its place in the font, and which of its outlines are holes you can look through. */
const SIGNS = {
  m: [0x13153], h: [0x1339b, [1, 2, 3]], d: [0x130a7], i: [0x131cb], l: [0x130ed], f: [0x13191], q: [0x1320e], y: [0x131cc],
  r: [0x1308b], t: [0x133cf], s: [0x132f4], kh: [0x1340d], km: [0x1318e], dj: [0x13193], mi: [0x133c7], give: [0x133d9],
  life: [0x132f9, [2]], whole: [0x13351], stable: [0x132bd], power: [0x13300], every: [0x1339f], good: [0x13124], make: [0x13079],
  scribe: [0x133de], man: [0x13000], town: [0x13296], land: [0x131fe], sun: [0x131f3], pyramid: [0x13274], water: [0x13217],
  boat: [0x1329b, [5]], falcon: [0x13143], eye: [0x13080], ibis: [0x1315e], star: [0x131fc], lotus: [0x131b8], one: [0x133e4],
  w: [0x13171], a: [0x1313f],
};

/** The signs of the big name: the sounds of Mohamed ElFeky (m-w-h-a-m-i-d, i-l-f-i-q-y), and some to run through first. */
const RUN = ['m', 'w', 'h', 'a', 'i', 'd', 'l', 'f', 'q', 'y', 'eye', 'water', 'star', 'sun', 'pyramid', 'town', 'life', 'stable', 'good', 'power', 'mi'];

/** The columns, read from the top. A group is one or more rows of signs; `ring` is a name in its cartouche. */
const COLUMNS = [
  // the scribe Mohamed (m-h-m-d), life, prosperity, health
  [[['scribe']], [['man']], { ring: ['m', 'h', 'm', 'd'] }, [['life', 'whole', 's']]],
  // beautiful Egypt
  [[['km']], [['m']], [['t', 'town']], [['good', 'f'], ['r', 't']]],
  // all life, stability and power
  [[['life', 'stable', 'power'], ['every']]],
  // given life like the sun, forever
  [[['give', 'life']], [['mi', 'i']], [['sun', 'one']], [['dj', 't']], [['land']]],
  // ElFeky (i-l-f-q-y), living forever
  [{ ring: ['i', 'l', 'f', 'q', 'y'] }, [['life']], [['dj', 't']], [['land']]],
  // making every good thing
  [[['make'], ['t']], [['kh', 't']], [['every'], ['t']], [['good', 'f'], ['r', 't']]],
  // pyramid, sun, water, boat
  [[['pyramid', 'one']], [['sun', 'one']], [['water']], [['boat'], ['one']]],
  // the falcon and eye of Horus, the ibis of Thoth, a star and a lotus
  [[['falcon']], [['eye']], [['ibis']], [['star']], [['lotus']]],
];

const file = createRequire(import.meta.url).resolve('@fontsource/noto-sans-egyptian-hieroglyphs/files/noto-sans-egyptian-hieroglyphs-egyptian-hieroglyphs-400-normal.woff');
const font = opentype.parse(new Uint8Array(readFileSync(file)).buffer);
const LINE = 2.1; // width of a line in the font, when a tall sign is 100 high
const round = (v) => Math.round(v * 1000) / 1000;

const signs = Object.fromEntries(
  Object.entries(SIGNS).map(([name, [code, holes = []]]) => {
    const path = font.charToGlyph(String.fromCodePoint(code)).getPath(0, 0, 100);
    const { x1, y1, x2, y2 } = path.getBoundingBox();
    const outlines = path.toPathData(1).split('M').slice(1).map((d) => `M${d.replace(/Z?\s*$/, 'Z')}`);
    const shapes = outlines.map((d) => {
      const n = d.match(/-?[\d.]+/g).map(Number);
      return Array.from({ length: n.length / 2 }, (_, i) => [n[i * 2], n[i * 2 + 1]]);
    });
    // the parts that stand alone, such as both reeds of a pair: they turn the same way as the first, and lie inside no other
    const solid = shapes.map((shape) => turn(shape) * turn(shapes[0]) > 0);
    const parts = outlines.filter((_, i) => solid[i] && !shapes.some((other, k) => k !== i && solid[k] && inside(shapes[i][0], other)));
    return [name, { x: x1, y: y1, width: x2 - x1, height: y2 - y1, outlines: outlines.join(''), parts: parts.join(''), holes: holes.map((i) => outlines[i]).join(''), inner: outlines.filter((d, i) => !parts.includes(d) && !holes.includes(i)).join('') }];
  }),
);

/** More than zero for one direction around the shape, less than zero for the other. */
function turn(shape) {
  return shape.reduce((sum, [x, y], i) => {
    const [nx, ny] = shape[(i + 1) % shape.length];
    return sum + x * ny - nx * y;
  }, 0);
}

function inside([x, y], shape) {
  return shape.reduce((is, [ax, ay], i) => {
    const [bx, by] = shape[(i + 1) % shape.length];
    return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !is : is;
  }, false);
}

/** A solid sign: its parts filled, the inner lines cut out, and the outer line put back. */
function draw(name, x, y, scale, fill, cut) {
  const { x: left, y: top, outlines, parts, holes } = signs[name];
  const at = `translate(${round(x - left * scale)} ${round(y - top * scale)}) scale(${round(scale)})`;
  const see = holes && `<path fill="${cut}" stroke="${fill}" stroke-width="${LINE * 1.7}" d="${holes}"/>`;
  return `<g transform="${at}"><path fill="${fill}" d="${parts}"/><path fill="${cut}" d="${outlines}"/><path fill="none" stroke="${fill}" stroke-width="${LINE * 2.3}" stroke-linejoin="round" d="${parts}"/>${see}</g>`;
}

await Promise.all([columns(), mark(), run()]);

/** White signs on black, in columns with a line between them. Every column repeats from top to bottom without a seam. */
async function columns() {
  const [WIDE, TALL, DETAIL] = [60, 640, 2]; // CSS pixels of a column, and picture pixels for each
  const [FULL, ROOM, ROW, GAP] = [0.43, 43, 5, 11]; // usual scale, width to fill, space between rows and between groups

  const row = (names, room) => {
    const width = names.reduce((sum, name) => sum + signs[name].width, 0);
    const between = (names.length - 1) * 5;
    const scale = Math.min(FULL, (room - between) / width);
    return { names, scale, width: width * scale + between, height: Math.max(...names.map((name) => signs[name].height)) * scale };
  };
  const measure = (group) => {
    const rows = group.ring ? group.ring.map((name) => row([name], 34)) : group.map((names) => row(names, ROOM));
    const height = rows.reduce((sum, { height }) => sum + height, 0) + (rows.length - 1) * ROW;
    return { ring: Boolean(group.ring), rows, height: height + (group.ring ? 34 : 0) };
  };

  let picture = '';
  COLUMNS.forEach((column, index) => {
    const once = column.map(measure);
    const length = (groups) => groups.reduce((sum, { height }) => sum + height + GAP, 0);
    const groups = [...once];
    while (length(groups) + length(once) <= TALL) groups.push(...once);
    // a short rest is filled with single groups, the longest that fits first
    for (const extra of [...once].sort((a, b) => b.height - a.height)) if (!extra.ring && length(groups) + extra.height + GAP <= TALL) groups.push(extra);
    const gap = GAP + (TALL - length(groups)) / groups.length;

    const middle = index * WIDE + WIDE / 2 + 1.5;
    let y = gap / 2;
    for (const { ring, rows, height } of groups) {
      let top = y + (ring ? 13 : 0);
      if (ring) {
        picture += `<rect x="${middle - 24}" y="${y + 1.5}" width="48" height="${height - 9}" rx="22" fill="none" stroke="#fff" stroke-width="3"/>
<path d="M${middle - 24} ${y + height - 2.5}h48" stroke="#fff" stroke-width="3.4"/>`;
      }
      for (const { names, scale, width, height: tall } of rows) {
        let x = middle - width / 2;
        for (const name of names) {
          picture += draw(name, x, top + (tall - signs[name].height * scale) / 2, scale, '#fff', '#000');
          x += signs[name].width * scale + 5;
        }
        top += tall + ROW;
      }
      y += height + gap;
    }
    picture += `<path d="M${index * WIDE + 1.5} 0v${TALL}" stroke="#fff" stroke-width="1.8"/>`;
  });
  const [w, h] = [COLUMNS.length * WIDE, TALL];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * DETAIL}" height="${h * DETAIL}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%"/>${picture}</svg>`;
  await sharp(Buffer.from(svg)).flatten().greyscale().webp({ quality: 50, effort: 6 }).toFile(place('desert/signs.webp'));
}

/** The mark: Mohamed's name in its cartouche, gold on dark like the columns under the sand. Under each sign waits its letter. */
function mark() {
  const [TALL, HIGH] = [44, 24]; // CSS pixels of the mark and of its tallest signs
  const letters = [['m', 'M', 1], ['h', 'H', 1], ['m', 'M', 1], ['d', 'D', 0.62]];
  let x = 17;
  const first = {}; // a sign that comes twice is only drawn once
  const drawn = letters.map(([name, letter, size]) => {
    const sign = signs[name];
    const scale = (HIGH * size) / 100;
    const width = sign.width * scale;
    const picture = name in first ? `<use href="#sign-${name}" x="${round(x - first[name])}"/>` : `<g id="sign-${name}">${draw(name, x, (TALL - sign.height * scale) / 2, scale, '#f0c566', '#14100b')}</g>`;
    first[name] ??= x;
    x += width + 6;
    return [`<g class="sign">${picture}</g>`, letter];
  });
  const wide = round(x - 6 + 17);
  const read = drawn.map(([sign, letter], i) => `${sign}<text class="letter" x="${round(wide / 2 + (i - 1.5) * 23)}" y="${TALL / 2}">${letter}</text>`);
  const svg = `<!-- Signs from Noto Sans Egyptian Hieroglyphs (SIL Open Font License). Made by tools/signs/bake.mjs -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${wide + 7} ${TALL}"><rect width="${wide}" height="${TALL}" rx="${TALL / 2}" fill="#14100b"/><rect x="3.5" y="3.5" width="${wide - 7}" height="${TALL - 7}" rx="${TALL / 2 - 3.5}" fill="none" stroke="#f0c566" stroke-width="1.25"/><path d="M${wide + 4} 2v${TALL - 4}" stroke="#14100b" stroke-width="4" stroke-linecap="round"/>${read.join('')}</svg>`;
  writeFileSync(place('name.svg'), svg);
}

/** One symbol for each sign, in the colour of the text around it. Its thin lines are cut out, so the sky shows through. */
function run() {
  // tenths of a unit, each point counted from the one before: whole numbers, and a third less to download
  const short = (d) => {
    let [x, y, startX, startY] = [0, 0, 0, 0];
    return d.replace(/([MLQC])([^MLQCZ]*)|Z/g, (_, command, numbers) => {
      if (!command) {
        [x, y] = [startX, startY];
        return 'z';
      }
      const points = numbers.match(/-?[\d.]+/g).map((v) => Math.round(v * 10));
      const steps = points.map((v, i) => v - (i % 2 ? y : x));
      [x, y] = points.slice(-2);
      if (command === 'M') [startX, startY] = [x, y];
      return command.toLowerCase() + steps.join(' ').replaceAll(' -', '-');
    });
  };
  const line = (width, d) => `<path fill="none" stroke="currentColor" stroke-width="${Math.round(width * 10)}" d="${short(d)}"/>`;
  const symbols = RUN.map((name) => {
    const { x, y, width, height, inner, parts, holes } = signs[name];
    const edge = LINE * 1.15; // half the outer line lies outside the sign
    const view = [x - edge, y - edge, width + 2 * edge, height + 2 * edge].map((v) => Math.round(v * 10)).join(' ');
    return `<symbol id="run-${name}" viewBox="${view}" stroke-linejoin="round"><path fill-rule="evenodd" d="${short(inner)}"/>${line(LINE * 2.3, parts)}${holes && line(LINE * 1.7, holes)}</symbol>`;
  });
  writeFileSync(place('hero/signs.svg'), `<!-- Signs from Noto Sans Egyptian Hieroglyphs (SIL Open Font License). Made by tools/signs/bake.mjs -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1">${symbols.join('')}</svg>`);
}
