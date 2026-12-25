import { createRiver, type Drop, type RiverState } from './river-render';

let river: ReturnType<typeof createRiver> | undefined;

self.onmessage = (event: MessageEvent<{ canvas?: OffscreenCanvas; state?: RiverState; drop?: Drop }>) => {
  const { canvas, state, drop } = event.data;
  if (canvas && state) river = createRiver(canvas, state, () => self.postMessage('ready'));
  else river?.then((it) => (state ? it?.update(state) : drop && it?.touch(drop)));
};
