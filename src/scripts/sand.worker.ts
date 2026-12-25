import { loadPicture } from './gl';
import { createSand, type CoverState } from './sand-render';

const updates = new Map<number, ReturnType<typeof createSand>>();
let picture: Promise<ImageBitmap | null> | undefined;

self.onmessage = (event: MessageEvent<{ id: number; canvas?: OffscreenCanvas; state: CoverState; sand?: string }>) => {
  const { id, canvas, state, sand } = event.data;
  if (canvas) {
    const ready = createSand(canvas, state, (picture ??= loadPicture(sand!)));
    ready.finally(() => self.postMessage(id));
    updates.set(id, ready);
  } else updates.get(id)?.then((update) => update?.(state));
};
