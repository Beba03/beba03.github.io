import { loadPicture } from './gl';
import { createSand, follow, pose, type CoverState } from './sand-render';
import sandUrl from '../assets/desert/sand.avif?url';

/** Everything here is decoration. Without WebGL or scripts, the projects are simply never buried. */
const worker =
  'transferControlToOffscreen' in HTMLCanvasElement.prototype && typeof Worker !== 'undefined'
    ? new Worker(new URL('./sand.worker.ts', import.meta.url), { type: 'module' })
    : null;
let ids = 0;
let picture: Promise<ImageBitmap | null> | undefined;
const sand = new URL(sandUrl, location.href).href;

/** `drawn` is called once the sand is there, or once it is clear that it can't be. */
function start(canvas: HTMLCanvasElement, state: CoverState, drawn: () => void): (state: CoverState) => void {
  if (!worker) {
    const ready = createSand(canvas, state, (picture ??= loadPicture(sand)));
    ready.finally(drawn);
    return (next) => void ready.then((update) => update?.(next));
  }
  const id = ids++;
  worker.addEventListener('message', (e) => e.data === id && drawn());
  const offscreen = canvas.transferControlToOffscreen();
  worker.postMessage({ id, canvas: offscreen, state, sand }, [offscreen]);
  return (next) => worker.postMessage({ id, state: next });
}

const updates: (() => void)[] = [];
let queued = false;
const queue = () => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    updates.forEach((update) => update());
  });
};

function makeCanvas(className: string, parent: HTMLElement) {
  const canvas = document.createElement('canvas');
  canvas.className = className;
  canvas.setAttribute('aria-hidden', 'true');
  parent.append(canvas);
  return canvas;
}

function bury(target: HTMLElement) {
  const holder = target.parentElement!;
  const wind = target.dataset.bury === 'left' ? -1 : 1;
  // room around the project for the mound, and for grains to fly downwind
  const room = { top: 130, bottom: 130, up: 120, down: 320 };
  const canvas = makeCanvas('sand-cover', holder);
  let dug = false; // reached by keyboard: clear it straight away

  const read = (): CoverState => {
    // where the project lies once it is level: the tilt must not change what we measure
    const outer = holder.getBoundingClientRect();
    const box = new DOMRect(outer.left + target.offsetLeft, outer.top + target.offsetTop, target.offsetWidth, target.offsetHeight);
    const from = innerHeight * 0.78;
    const to = innerHeight * 0.52 - box.height / 2;
    const progress = dug ? 1 : Math.min(1, Math.max(0, (from - box.top) / Math.max(from - to, innerHeight * 0.3)));
    return {
      width: box.width + room.up + room.down,
      height: box.height + room.top + room.bottom,
      scale: Math.min(devicePixelRatio, 1.25),
      box: [wind > 0 ? room.up : room.down, room.top, box.width, box.height],
      wind,
      progress,
      anchor: [Math.round(box.left + scrollX - (wind > 0 ? room.up : room.down)), Math.round(box.top + scrollY - room.top)],
      visible: !document.hidden && box.top < innerHeight + 200 && box.bottom > -200,
    };
  };
  const fit = () => {
    const x = target.offsetLeft - (wind > 0 ? room.up : room.down);
    canvas.style.cssText = `left:${x}px;top:${target.offsetTop - room.top}px;width:${target.offsetWidth + room.up + room.down}px;height:${target.offsetHeight + room.top + room.bottom}px`;
  };
  fit();
  let last = '';
  let goal = read().progress;
  // out of sight until its sand is ready, so it never flashes up unburied
  const appear = () => (target.style.opacity = '');
  if (goal < 1) target.style.opacity = '0';
  setTimeout(appear, 4000);
  const send = start(canvas, read(), appear);

  /* The project lies tilted in the sand, and turns level as it comes out. */
  let now = goal;
  let frame = 0;
  let then = 0;
  const lay = () => {
    const { angle, scale, sunk } = pose(now, wind);
    target.style.transform = now < 1 ? `translateY(${sunk}px) rotate(${angle}rad) scale(${scale})` : '';
    // its own layer until it is level: drawn tilted into the page, it made the first scroll stutter
    target.style.willChange = now < 1 ? 'transform' : '';
  };
  const turn = (at: number) => {
    now = follow(now, goal, Math.min(at - then, 60) / 1000);
    then = at;
    frame = now === goal ? 0 : requestAnimationFrame(turn);
    lay();
  };
  lay();
  updates.push(() => {
    const state = read();
    const key = JSON.stringify(state);
    if (key !== last) send(state);
    last = key;
    goal = state.progress;
    if (frame || now === goal) return;
    then = performance.now();
    frame = requestAnimationFrame(turn);
  });
  new ResizeObserver(() => {
    fit();
    queue();
  }).observe(target);
  target.addEventListener('focusin', (e) => {
    if (!(e.target as HTMLElement).matches(':focus-visible')) return;
    dug = true;
    queue();
  });
}

if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.querySelectorAll<HTMLElement>('[data-bury]').forEach(bury);
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  // Sent straight away: animation frames stop while a tab is hidden.
  document.addEventListener('visibilitychange', () => updates.forEach((update) => update()));

  /* The mouse blows the sand about. Set up after the entrance: before that the graphics card is busy, and asking it for
     another canvas would freeze the page for half a second. */
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const setUp = async () => {
      const { startWind } = await import('./wind');
      const push = await startWind(document.querySelector('main')!);
      if (push) addEventListener('pointermove', (e) => e.pointerType === 'mouse' && push(e.clientX, e.clientY), { passive: true });
    };
    const later = () => setTimeout(setUp, 2600);
    if (document.readyState === 'complete') later();
    else addEventListener('load', later);
  }
}
