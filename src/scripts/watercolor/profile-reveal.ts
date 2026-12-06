import { watercolorDesktopMedia } from '../../data/seasons';
import { prepareMasks, rhythm } from './reveal-masks';

export function mountSectionReveal(section: HTMLElement) {
  const desktop = matchMedia(watercolorDesktopMedia);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const groups = [...section.querySelectorAll<HTMLElement>('[data-paint]')];
  const observers: IntersectionObserver[] = [];
  const playing = new Map<HTMLElement, number>();
  let finished = false;

  function finishGroup(group: HTMLElement) {
    window.clearTimeout(playing.get(group));
    playing.delete(group);
    delete group.dataset.paintState;
  }

  function show() {
    finished = true;
    for (const observer of observers.splice(0)) observer.disconnect();
    delete section.dataset.paintReady;
    for (const group of groups) finishGroup(group);
  }

  section.addEventListener('paint:show', show);
  section.addEventListener('focusin', show);
  section.addEventListener('animationend', (event) => {
    if (event.animationName === 'profile-paint-in' && event.target instanceof HTMLElement) {
      finishGroup(event.target);
    }
  });
  section.addEventListener('animationcancel', (event) => {
    if (event.target instanceof HTMLElement && playing.has(event.target)) show();
  });
  window.addEventListener('resize', show);
  window.addEventListener('pagehide', show);
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && playing.size) show();
  });
  window.addEventListener('hashchange', () => {
    const target = document.getElementById(location.hash.slice(1));
    if (section.contains(target)) show();
  });
  reduced.addEventListener('change', show);

  if (
    !desktop.matches ||
    reduced.matches ||
    typeof CSS.registerProperty !== 'function' ||
    !CSS.supports('mask-composite', 'intersect') ||
    !('IntersectionObserver' in window)
  )
    return;

  function arm() {
    if (finished) return;
    const header = document.querySelector('.site-header')?.getBoundingClientRect().height ?? 0;
    const viewportHeight = Math.max(1, innerHeight - header);
    section.dataset.paintReady = '';
    for (const group of groups) {
      const { width, height, top, bottom } = group.getBoundingClientRect();
      // Keep groups already in view legible on deep links and slow loads.
      if (!width || !height || (top < innerHeight && bottom > header)) continue;
      const [delay, duration] = rhythm[group.dataset.paint as keyof typeof rhythm];
      const threshold = Math.min(0.3, (viewportHeight * 0.3) / height);
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (finished || !entry?.isIntersecting || entry.intersectionRatio < threshold) return;
          observer.disconnect();
          group.dataset.paintState = 'playing';
          playing.set(group, window.setTimeout(show, duration + delay + 200));
        },
        { rootMargin: `-${Math.round(header)}px 0px 0px`, threshold },
      );
      group.style.setProperty('--paint-delay', delay + 'ms');
      group.style.setProperty('--paint-duration', duration + 'ms');
      observers.push(observer);
      group.dataset.paintState = 'waiting';
      observer.observe(group);
    }
  }

  void prepareMasks().then(arm).catch(show);
}

const profile = document.querySelector<HTMLElement>('[data-profile-reveal]');
if (profile) {
  const hash = location.hash;
  const target = document.getElementById(hash.slice(1));
  if (target && profile.contains(target)) {
    requestAnimationFrame(() => {
      if (location.hash === hash) target.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  }
  mountSectionReveal(profile);
}
