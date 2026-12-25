/** Runs something once, when an element is this many pixels away from being in view. */
export function whenNear(element: Element, distance: number, run: () => void) {
  const near = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    near.disconnect();
    run();
  }, { rootMargin: `${distance}px` });
  near.observe(element);
}
