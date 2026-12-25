import { gsap } from 'gsap';
import replay from '../data/chess-replay.json';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Chess: replay a full game, move by move. */
function chessTimeline(board: HTMLElement) {
  const pieces = [...board.querySelectorAll<HTMLElement>('.piece')];
  const [from, to] = board.querySelectorAll<HTMLElement>('.mark');
  const spot = (square: string) => ({
    left: `${(square.charCodeAt(0) - 97) * 12.5}%`,
    top: `${(8 - Number(square[1])) * 12.5}%`,
  });
  const timeline = gsap.timeline({ repeat: -1, paused: true });
  replay.steps.forEach((step, i) => {
    const at = 0.8 + i * 1.15;
    const slide = { duration: 0.5, ease: 'power2.inOut' };
    timeline.set(from, { ...spot(step.from), autoAlpha: 1 }, at);
    timeline.set(to, { ...spot(step.to), autoAlpha: 1 }, at);
    timeline.set(pieces[step.piece], { zIndex: 3 }, at);
    timeline.to(pieces[step.piece], { ...spot(step.to), ...slide }, at);
    timeline.set(pieces[step.piece], { zIndex: 1 }, at + 0.55);
    if (step.takes !== undefined) timeline.to(pieces[step.takes], { autoAlpha: 0, scale: 0.6, duration: 0.22 }, at + 0.32);
    if (step.rook) timeline.to(pieces[step.rook[0] as number], { ...spot(step.rook[1] as string), ...slide }, at + 0.15);
  });
  // hold on checkmate, then clear the board before starting again
  timeline.to(board, { opacity: 0, duration: 0.5 }, '+=3');
  return timeline;
}

/* Project screens: slow pan down each one, then cross-fade to the next. */
function setUpReel(root: HTMLElement) {
  const stage = root.querySelector<HTMLElement>('.stage')!;
  const shots = [...root.querySelectorAll<HTMLElement>('.shot')];
  let timeline: gsap.core.Timeline | undefined; // built the first time it is needed

  let build: () => gsap.core.Timeline;
  const board = root.querySelector<HTMLElement>('.board');
  if (board) {
    build = () => chessTimeline(board);
  } else {
    const overflow = (shot: HTMLElement) =>
      shot.dataset.fit === 'contain'
        ? 0
        : -Math.max(0, shot.querySelector('img')!.offsetHeight - stage.clientHeight);
    build = () => {
      const timeline = gsap.timeline({ repeat: -1, paused: true });
      shots.forEach((shot, i) => {
        const img = shot.querySelector('img')!;
        const next = shots[(i + 1) % shots.length];
        const start = i * 5;
        timeline.fromTo(img, { y: 0 }, { y: () => overflow(shot), duration: 2.8, ease: 'sine.inOut', immediateRender: false }, start + 1.1);
        if (next !== shot) {
          // the next screen fades in on top, so the window never turns see-through
          timeline.set(shot, { zIndex: 1 }, start + 4.6);
          timeline.fromTo(next, { autoAlpha: 0, zIndex: 2 }, { autoAlpha: 1, duration: 0.7, ease: 'none', immediateRender: false }, start + 4.6);
          timeline.set(shot, { autoAlpha: 0 }, start + 5.31);
        }
        timeline.set(img, { y: 0 }, start + 5.31);
      });
      return timeline;
    };
  }

  new IntersectionObserver(
    ([entry]) => {
      if (entry.isIntersecting) (timeline ??= build()).play();
      else timeline?.pause();
    },
    { threshold: 0.35 },
  ).observe(stage);
}
if (!reduced) document.querySelectorAll<HTMLElement>('.window').forEach(setUpReel);

/* Copy email */
document.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((button) => {
  const label = button.textContent;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy!);
      button.textContent = 'Email copied';
    } catch {
      button.textContent = 'Copy failed, select the address instead';
    }
    setTimeout(() => (button.textContent = label), 2400);
  });
});

/* First screen: clouds and birds stop while it is out of sight. */
const hero = document.querySelector<HTMLElement>('.hero');
if (hero) new IntersectionObserver(([entry]) => hero.classList.toggle('asleep', !entry.isIntersecting)).observe(hero);

/* Floating contact button: steps aside at the contact section, beside the "Email me" button, and while it would cover open project details. */
const float = document.querySelector<HTMLElement>('.contact-float');
const contact = document.querySelector('#contact');
const beneath = new Set<Element>();
function placeFloat() {
  float?.classList.toggle('away', [...beneath].some((el) => !el.matches('.panel:not(.open)')));
}
const watch = (targets: Iterable<Element>, options: IntersectionObserverInit) => {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => (entry.isIntersecting ? beneath.add(entry.target) : beneath.delete(entry.target)));
    placeFloat();
  }, options);
  for (const target of targets) observer.observe(target);
};
if (contact) watch([contact], { threshold: 0.25 });
watch(document.querySelectorAll('.hero .actions'), {});
watch(document.querySelectorAll('.panel'), { rootMargin: '-86% 0px 0px 0px' }); // the strip the button sits in

/* Project details: the panel unfolds under its project. */
document.querySelectorAll<HTMLButtonElement>('.expand').forEach((button) => {
  const panel = document.getElementById(button.getAttribute('aria-controls')!)!;
  const label = button.querySelector('span')!;
  button.addEventListener('click', () => {
    const open = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(open));
    label.textContent = open ? 'Close details' : 'How I built it';
    panel.classList.toggle('open', open);
    placeFloat();
  });
});

/* Buttons stay still until the mouse is over them, then lean towards it. */
if (!reduced && matchMedia('(hover: hover)').matches) {
  document.querySelectorAll<HTMLElement>('.button, .contact-float').forEach((button) => {
    const pull = button.closest('.hero') ? 0.5 : 1; // the first screen is the calm one
    button.addEventListener('pointermove', (e) => {
      const box = button.getBoundingClientRect();
      const x = (e.clientX - box.left - box.width / 2) * 0.1 * pull;
      const y = (e.clientY - box.top - box.height / 2) * 0.2 * pull;
      button.style.translate = `${x}px ${y}px`;
    });
    button.addEventListener('pointerleave', () => (button.style.translate = ''));
  });
}
