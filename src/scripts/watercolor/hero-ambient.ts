import { isSeason, type Season } from '../../data/seasons';
import type { mountSeasonState } from './season-state';

type SeasonController = NonNullable<ReturnType<typeof mountSeasonState>>;

export function withSeasonAmbient(controller: SeasonController) {
  const host = document.querySelector<HTMLElement>('[data-seasonal-ambient]');
  const hero = document.querySelector<HTMLElement>('[data-watercolor-hero]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let pending: Season | undefined;
  let removeEvent: (() => void) | undefined;

  function play(season: Season) {
    if (!host || reduced.matches || document.hidden) return;
    const template = host.querySelector<HTMLTemplateElement>(
      'template[data-ambient-season="' + season + '"]',
    );
    const layer = template?.content.firstElementChild?.cloneNode(true);
    if (!(layer instanceof HTMLElement)) return;

    removeEvent?.();
    const scope = new AbortController();
    let frame = 0;
    if (season === 'summer' && hero) {
      const updateBoundary = () => {
        frame = 0;
        const edge = Math.max(0, Math.min(innerHeight, hero.getBoundingClientRect().bottom));
        layer.style.setProperty('--ambient-hero-bottom', edge + 'px');
      };
      const scheduleBoundary = () => {
        if (!frame) frame = requestAnimationFrame(updateBoundary);
      };
      updateBoundary();
      window.addEventListener('scroll', scheduleBoundary, { passive: true, signal: scope.signal });
      window.addEventListener('resize', scheduleBoundary, { signal: scope.signal });
    }

    layer.dataset.ambientEffect = season;
    host.append(layer);
    const finish = () => {
      if (removeEvent !== finish) return;
      removeEvent = undefined;
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      scope.abort();
      layer.remove();
    };
    const timer = window.setTimeout(finish, 7200);
    removeEvent = finish;
    void Promise.allSettled(
      layer.getAnimations({ subtree: true }).map((animation) => animation.finished),
    ).then(finish);
  }

  function confirm() {
    const state = controller.state();
    if (state.phase !== 'idle' || !pending) return;
    const requested = pending;
    pending = undefined;
    if (state.confirmed === requested) play(requested);
  }

  function reset() {
    pending = undefined;
    removeEvent?.();
  }

  if (host) {
    controller.subscribe(confirm);
    window.addEventListener('pagehide', reset, { capture: true });
    window.addEventListener(
      'resize',
      () => {
        pending = undefined;
      },
      { capture: true },
    );
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) reset();
    });
    reduced.addEventListener('change', reset);
  }

  return (value: unknown) => {
    const before = controller.state();
    if (!host || !isSeason(value) || !controller.canSelect(value) || value === before.destination)
      return controller.choose(value);

    pending = undefined;
    if (!controller.choose(value)) return false;
    removeEvent?.();
    if (value !== before.confirmed && !document.hidden && !reduced.matches) {
      pending = value;
      confirm();
    }
    return true;
  };
}
