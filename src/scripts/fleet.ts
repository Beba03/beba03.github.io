import { whenNear } from './near';
import { farBank } from './river';

/** Skills: feluccas sail down the Nile from left to right, each on its own course and at its own pace.
    A boat that has left the picture comes back in on the left, on a new course. */
interface Boat {
  item: HTMLElement;
  /** Width of its name, in ems. */
  name: number;
  voyage?: Voyage;
  sail?: Animation;
}
interface Voyage {
  boat: Boat;
  /** When it sets off, in seconds on the river's clock. */
  leaves: number;
  /** 0 sails along the far bank, 1 right in front of the visitor. */
  near: number;
  width: number;
  speed: number;
  /** How far it drifts off its line and back, in pixels, and where in that movement it starts. */
  drift: number;
  phase: number;
}
type Box = readonly [left: number, top: number, right: number, bottom: number];

const HEIGHT = 1150 / 960; // of the picture, for its width
const WATERLINE = 0.8; // where the hull meets the water, from the top of the picture
/* How far a boat looks ahead when it chooses a course: this many times, with this many seconds in between. */
const LOOKS = 34;
const LOOK = 2.6;
/* The boat in boxes, measured in boat widths from its left end at the waterline. */
const LOGO: Box = [0.25, -0.57, 0.57, -0.25];
const SOLID: Box[] = [[0, -0.22, 0.97, 0], [0.12, -0.44, 0.72, -0.19], [0.2, -0.68, 0.58, -0.44], [0.28, -0.97, 0.47, -0.68]]; // hull, then the sail up to its tip

const between = (from: number, to: number) => from + Math.random() * (to - from);
const shared = (a: Box, b: Box) =>
  Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

function launch(fleet: HTMLElement) {
  const river = fleet.querySelector<HTMLElement>('ul')!;
  const boats: Boat[] = [...river.querySelectorAll<HTMLElement>('li')].map((item) => ({ item, name: 0 }));
  let width = 0, height = 0, em = 16;
  let largest = 0; // the closest boat, in pixels

  let past = 0, since = 0; // the clock stands still while nobody is looking
  const now = () => past + (since && (performance.now() - since) / 1000);

  const lettering = (v: Voyage) => Math.max(0.9, 0.5 + v.width * 0.003); // in ems
  const lasts = (v: Voyage) => (width + v.width * 2.4) / v.speed;
  /** Where the hull is at a given time: its left end, and the height of the water there. */
  const place = (v: Voyage, at: number): [number, number] => {
    const t = at - v.leaves;
    const x = t * v.speed - v.width * 1.1 + Math.sin(t * 0.19 + v.phase) * v.width * 0.09; // gusts
    const bank = farBank(width);
    const along = (x + v.width / 2) / width;
    const far = bank.start + 62 + v.width * 0.24 - bank.climb * along;
    const close = height - 44 - v.width * 0.1;
    return [x, far + (close - far) * v.near + Math.sin(t * 0.13 + v.phase * 2) * v.drift];
  };

  /** The parts of a boat to keep in sight, and all that can cover those of a boat behind it. */
  const outline = (v: Voyage, at: number) => {
    const [x, y] = place(v, at);
    const w = v.width, middle = x + w * 0.48, half = (v.boat.name * lettering(v) * em) / 2;
    const box = ([left, top, right, bottom]: Box): Box => [x + left * w, y + top * w, x + right * w, y + bottom * w];
    const name: Box = [middle - half, y + w * 0.05, middle + half, y + w * 0.05 + 28];
    return { x: x + w / 2, y, seen: [name, box(LOGO)], solid: [name, ...SOLID.map(box)] };
  };
  type Outline = ReturnType<typeof outline>;
  /** How much two boats are in each other's way. */
  const trouble = (a: Outline, b: Outline) => {
    if (Math.abs(a.x - b.x) > largest * 1.4) return 0;
    const [back, front] = a.y < b.y ? [a, b] : [b, a];
    let lost = 0;
    for (const part of back.seen) for (const solid of front.solid) lost += shared(part, solid);
    const close = Math.max(0, 1 - Math.hypot(a.x - b.x, (a.y - b.y) * 1.7) / (largest * 1.4));
    return (lost / largest ** 2) * 30 + close ** 2 * 4;
  };

  /** Tries random courses and keeps the one with the clearest view of every name and logo, and the most room around the boat.
      `start` gives the seconds until it sets off for a trip of a given length; below zero, it is already on its way. */
  const plot = (boat: Boat, start: (trip: number) => number) => {
    const from = now();
    const others = boats.flatMap((it) => (it !== boat && it.voyage) || []);
    const ahead = Array.from({ length: LOOKS }, (_, i) => {
      const at = from + i * LOOK;
      return others.filter((v) => at > v.leaves && at < v.leaves + lasts(v)).map((v) => outline(v, at));
    });
    let best: Voyage | undefined;
    let least = Infinity;
    for (let i = 0; i < 60; i++) {
      const near = Math.random();
      const size = largest * (0.56 + 0.44 * near);
      const v: Voyage = { boat, leaves: 0, near, width: size, speed: size * between(0.115, 0.185), drift: between(3, 9), phase: between(0, 6.3) };
      const wait = start(lasts(v));
      v.leaves = from + wait;
      const first = Math.max(0, Math.ceil(wait / LOOK));
      const looks = Math.max(1, Math.min(LOOKS, Math.floor((wait + lasts(v)) / LOOK)) - first);
      let cost = 0;
      // no need to look any further once it is worse than the best so far
      for (let n = first; n < first + looks && cost < least * looks; n++) {
        const mine = outline(v, from + n * LOOK);
        for (const theirs of ahead[n] ?? []) cost += trouble(mine, theirs);
      }
      if (cost / looks < least) [best, least] = [v, cost / looks];
    }
    return best!;
  };

  const setOff = (boat: Boat, start: (trip: number) => number) => {
    const v = (boat.voyage = plot(boat, start));
    const { item } = boat;
    item.style.setProperty('--size', `${v.width.toFixed(1)}px`);
    item.style.fontSize = `${lettering(v).toFixed(3)}em`;
    item.style.zIndex = String(Math.round(v.near * 100));
    const steps = 30;
    const frames = Array.from({ length: steps + 1 }, (_, i) => {
      const [x, y] = place(v, v.leaves + (lasts(v) * i) / steps);
      return { transform: `translate(${x.toFixed(1)}px, ${(y - v.width * HEIGHT * WATERLINE).toFixed(1)}px)` };
    });
    const ahead = v.leaves - now();
    boat.sail?.cancel();
    boat.sail = item.animate(frames, { duration: lasts(v) * 1000, delay: Math.max(0, ahead) * 1000, fill: 'both' });
    boat.sail.currentTime = Math.max(0, -ahead) * 1000;
    if (!since) boat.sail.pause();
    boat.sail.onfinish = () => setOff(boat, () => between(0.5, 5));
  };

  let plan = 0;
  const start = async () => {
    const mine = ++plan;
    width = river.clientWidth;
    height = river.clientHeight;
    em = parseFloat(getComputedStyle(river).fontSize);
    largest = Math.min(280, Math.max(158, width * 0.19));
    for (const boat of boats) boat.voyage = undefined;
    // most are already on their way when the visitor arrives
    for (const boat of boats) {
      setOff(boat, (trip) => between(-0.85 * trip, 5));
      await new Promise(requestAnimationFrame); // one a frame, so that planning never holds up scrolling
      if (mine !== plan) return;
    }
    fleet.classList.add('sailing');
  };

  // boats that wait beside the river are out of sight, where the browser would leave their pictures for too late
  for (const picture of river.querySelectorAll('img')) picture.loading = 'eager';
  for (const boat of boats) {
    const name = boat.item.querySelector('strong')!;
    boat.name = name.offsetWidth / parseFloat(getComputedStyle(name).fontSize);
  }
  start();

  let seen = false;
  const settle = () => {
    const awake = seen && !document.hidden;
    if (awake === since > 0) return;
    if (awake) since = performance.now();
    else [past, since] = [now(), 0];
    fleet.classList.toggle('asleep', !awake);
    for (const { sail } of boats) if (awake) sail?.play(); else sail?.pause();
  };
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    settle();
  }, { rootMargin: '100px' }).observe(river);
  document.addEventListener('visibilitychange', settle);
  new ResizeObserver(() => {
    if (river.clientWidth !== width) start();
  }).observe(river);
}

const fleet = document.querySelector<HTMLElement>('.fleet');
// after the water, so that they don't both start in the same moment
if (fleet && !matchMedia('(prefers-reduced-motion: reduce)').matches) whenNear(fleet, 900, () => launch(fleet));
