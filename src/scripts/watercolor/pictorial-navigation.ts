import type { Point } from './field';
import { navigationSurface } from './navigation-surface';

const duration = {
  outward: { cover: 800, reveal: 550 },
  return: { cover: 650, reveal: 650 },
};

export function pointOf(link: HTMLAnchorElement, hotspot: boolean): Point {
  const rect = link.getBoundingClientRect();
  const radius = parseFloat(getComputedStyle(link, '::before').width) / 2;
  const x = !hotspot
    ? rect.left + rect.width / 2
    : link.dataset.side === 'left'
      ? rect.right - radius
      : rect.left + radius;
  const clamp = (value: number) => Math.max(0, Math.min(1, value));
  return [
    clamp(x / document.documentElement.clientWidth),
    clamp((rect.top + rect.height / 2) / window.innerHeight),
  ];
}

function timeline(ms: number, draw: (progress: number) => void, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    let frame = 0;
    let start: number | undefined;
    function stop() {
      cancelAnimationFrame(frame);
      signal.removeEventListener('abort', abort);
    }
    function abort() {
      stop();
      reject(signal.reason);
    }
    function tick(now: number) {
      start ??= now;
      const progress = ms ? Math.min(1, (now - start) / ms) : 1;
      try {
        draw(progress * progress * (3 - 2 * progress));
      } catch (error) {
        stop();
        reject(error);
        return;
      }
      if (progress === 1) {
        stop();
        resolve();
      } else frame = requestAnimationFrame(tick);
    }
    signal.addEventListener('abort', abort, { once: true });
    frame = requestAnimationFrame(tick);
  });
}

export async function travel(
  departure: HTMLAnchorElement,
  returning: boolean,
  land: () => void,
  returnHotspot: () => HTMLAnchorElement | undefined,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const surface = navigationSurface(signal);
  const times = returning ? duration.return : duration.outward;
  let exit: ReturnType<typeof surface.mask> | undefined;
  let entry: ReturnType<typeof surface.mask> | undefined;
  try {
    exit = surface.mask(pointOf(departure, !returning), returning);
    const outgoing = exit;
    await timeline(times.cover, (p) => surface.draw(outgoing, p), signal);
    // Present a fully opaque frame before changing the scroll position or hash.
    await timeline(0, land, signal);
    const hotspot = returning ? returnHotspot() : undefined;
    if (returning && !hotspot) return;
    entry = hotspot ? surface.mask(pointOf(hotspot, true), true, 35) : undefined;
    const incoming = entry ?? outgoing;
    await timeline(times.reveal, (p) => surface.draw(incoming, 1 - p), signal);
  } finally {
    entry?.dispose();
    exit?.dispose();
    surface.dispose();
  }
}
