const duration = 680;
const scrollingKeys = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '];

export function previewNavigation(profile: HTMLElement, reduced: MediaQueryList, show: () => void) {
  let frame = 0;

  function stop() {
    if (!frame) return;
    cancelAnimationFrame(frame);
    frame = 0;
    show();
  }

  function jump(to: HTMLElement) {
    to.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  document.addEventListener(
    'click',
    (event) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey ||
        !(event.target instanceof Element)
      )
        return;
      const link = event.target.closest<HTMLAnchorElement>('a[href]');
      if (!link || link.target || link.hasAttribute('download')) return;
      stop();
      if (!link.getAttribute('href')?.startsWith('#')) return;
      const id = link.hash.slice(1);
      if (id !== profile.id && id !== 'inicio') return;
      const destination = document.getElementById(id);
      if (!destination) return;
      event.preventDefault();
      const keyboard = event.detail === 0;

      const arrive = () => {
        frame = 0;
        if (location.hash !== link.hash) history.pushState(null, '', link.hash);
        jump(destination);
        if (keyboard) {
          destination.querySelector<HTMLElement>('h1, h2')?.focus({ preventScroll: true });
        }
      };

      const startY = window.scrollY;
      const offset =
        parseFloat(getComputedStyle(document.documentElement).scrollPaddingBlockStart) || 0;
      const targetY = Math.max(0, startY + destination.getBoundingClientRect().top - offset);
      if (reduced.matches || Math.abs(startY - targetY) < 1) {
        arrive();
        return;
      }
      let start: number | undefined;
      function tick(now: number) {
        start ??= now;
        const t = Math.min(1, (now - start) / duration);
        const eased = t * t * (3 - 2 * t);
        window.scrollTo({ top: startY + (targetY - startY) * eased, behavior: 'instant' });
        if (t < 1) frame = requestAnimationFrame(tick);
        else arrive();
      }
      frame = requestAnimationFrame(tick);
    },
    { capture: true },
  );

  for (const event of ['wheel', 'touchstart', 'resize', 'pagehide', 'popstate']) {
    window.addEventListener(event, stop, { passive: true });
  }
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') stop();
      if (
        scrollingKeys.includes(event.key) &&
        !(
          event.target instanceof Element &&
          event.target.closest(
            'button, select, input, textarea, [contenteditable], [role="combobox"]',
          )
        )
      )
        stop();
    },
    { capture: true },
  );
  window.addEventListener('hashchange', () => {
    stop();
    if (location.hash === '#perfil' || location.hash === '#perfil-title') show();
  });
  reduced.addEventListener('change', stop);
  return { stop, jump };
}
