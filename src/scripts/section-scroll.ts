const duration = 680;
const scrollingKeys = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '];

export function createSectionScroll(cancelled: () => void) {
  let frame = 0;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  function stop() {
    if (!frame) return;
    cancelAnimationFrame(frame);
    frame = 0;
    cancelled();
  }

  for (const event of ['wheel', 'touchstart', 'resize', 'pagehide', 'popstate', 'hashchange']) {
    window.addEventListener(event, stop, { passive: true });
  }
  reduced.addEventListener('change', stop);
  window.addEventListener(
    'keydown',
    (event) => {
      if (
        event.key === 'Escape' ||
        (scrollingKeys.includes(event.key) &&
          !(
            event.target instanceof Element &&
            event.target.closest(
              'button, select, input, textarea, [contenteditable], [role="combobox"]',
            )
          ))
      )
        stop();
    },
    { capture: true },
  );

  function go(target: HTMLElement, hash: string, immediate: boolean, onArrival: () => void) {
    const origin = window.scrollY;
    const arrive = () => {
      frame = 0;
      if (location.hash !== hash) {
        // Commit history only after the scroll completes, with the original entry's position.
        window.scrollTo({ top: origin, behavior: 'instant' });
        try {
          history.pushState(null, '', hash);
        } catch {
          location.hash = hash;
        }
      }
      target.scrollIntoView({ block: 'start', behavior: 'instant' });
      onArrival();
    };
    const offset =
      parseFloat(getComputedStyle(document.documentElement).scrollPaddingBlockStart) || 0;
    const margin = parseFloat(getComputedStyle(target).scrollMarginBlockStart) || 0;
    const destination = Math.max(0, origin + target.getBoundingClientRect().top - offset - margin);
    if (immediate || reduced.matches || Math.abs(origin - destination) < 1) {
      arrive();
      return;
    }
    let start: number | undefined;
    function tick(now: number) {
      start ??= now;
      const t = Math.min(1, (now - start) / duration);
      window.scrollTo({
        top: origin + (destination - origin) * t * t * (3 - 2 * t),
        behavior: 'instant',
      });
      if (t < 1) frame = requestAnimationFrame(tick);
      else arrive();
    }
    frame = requestAnimationFrame(tick);
  }

  return { go, stop };
}
