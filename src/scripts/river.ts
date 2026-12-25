import { whenNear } from './near';
import { createRiver, type Drop, type RiverState } from './river-render';

/** The far bank under the "Skills" heading, in pixels: how far down it starts on the left, and how much it climbs towards the right. */
export function farBank(width: number) {
  const wide = Math.min(1, width / 1440);
  return { start: 70 + 40 * wide, climb: 40 + 130 * wide };
}

/** Fills the river that carries the skills and certificates. Without WebGL or scripts, plain green water shows instead. */
const nile = document.querySelector<HTMLElement>('.nile');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

function start(nile: HTMLElement) {
  const canvas = document.createElement('canvas');
  canvas.className = 'water';
  canvas.setAttribute('aria-hidden', 'true');
  let visible = true;

  const read = (): RiverState => {
    const box = nile.getBoundingClientRect();
    const place = (el: Element): [number, number, number, number] => {
      const it = el.getBoundingClientRect();
      return [it.left - box.left, it.top - box.top, it.width, it.height];
    };
    const heading = nile.querySelector('#skills-title')!.getBoundingClientRect();
    const bank = farBank(box.width);
    return {
      width: Math.round(box.width),
      height: Math.round(box.height),
      scale: devicePixelRatio >= 1.5 ? 1 : 0.75,
      banks: [heading.bottom - box.top + bank.start, box.height - 140, bank.climb],
      islands: [...nile.querySelectorAll('.island')].map(place),
      calm: place(nile.querySelector('#certs-title')!),
      view: [-box.top, innerHeight - box.top],
      moving: visible && !still && !document.hidden,
    };
  };

  const ready = () => nile.classList.add('flowing');
  let send: (message: { state: RiverState } | { drop: Drop }) => void;
  const first = read();
  if ('transferControlToOffscreen' in canvas && typeof Worker !== 'undefined') {
    const worker = new Worker(new URL('./river.worker.ts', import.meta.url), { type: 'module' });
    const offscreen = canvas.transferControlToOffscreen();
    worker.onmessage = ready;
    worker.postMessage({ canvas: offscreen, state: first }, [offscreen]);
    send = (message) => worker.postMessage(message);
  } else {
    const river = createRiver(canvas, first, ready);
    send = (message) => void river.then((it) => ('state' in message ? it?.update(message.state) : it?.touch(message.drop)));
  }
  nile.prepend(canvas);

  let queued = false;
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      if (visible) send({ state: read() });
    });
  };
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    send({ state: read() });
  }, { rootMargin: '200px' }).observe(nile);
  new ResizeObserver(queue).observe(nile);
  addEventListener('scroll', queue, { passive: true });
  document.addEventListener('visibilitychange', () => send({ state: read() }));

  /* The mouse leaves rings on the water. */
  if (still || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  let from = [0, 0];
  nile.addEventListener('pointermove', (e) => {
    const distance = Math.hypot(e.clientX - from[0], e.clientY - from[1]);
    if (distance < 46) return;
    from = [e.clientX, e.clientY];
    const box = nile.getBoundingClientRect();
    send({ drop: [e.clientX - box.left, e.clientY - box.top, Math.min(1, 0.45 + distance / 260)] });
  }, { passive: true });
}

if (nile) whenNear(nile, 1400, () => start(nile));
