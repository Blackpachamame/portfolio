import { watercolorDesktopMedia } from '../../data/seasons';
import { prepareMasks, rhythm } from './reveal-masks';

const limitedGroups = new Set([
  'entry-meta',
  'entry-body',
  'project-image',
  'project-copy',
  'stack-group',
  'contact-details',
]);
const activeContent = new Set<HTMLElement>();
let masks: Promise<void> | undefined;
let masksReady = false;

function loadMasks() {
  masks ??= prepareMasks().then(() => {
    masksReady = true;
  });
  return masks;
}

export function mountSectionReveal(section: HTMLElement) {
  const desktop = matchMedia(watercolorDesktopMedia);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const groups = [...section.querySelectorAll<HTMLElement>('[data-paint]')];
  const observers: IntersectionObserver[] = [];
  const playing = new Map<HTMLElement, number>();
  let cycle = 0;

  function finishGroup(group: HTMLElement) {
    window.clearTimeout(playing.get(group));
    playing.delete(group);
    activeContent.delete(group);
    delete group.dataset.paintState;
  }

  function show() {
    cycle++;
    for (const observer of observers.splice(0)) observer.disconnect();
    delete section.dataset.paintReady;
    for (const group of groups) finishGroup(group);
  }

  section.addEventListener('paint:show', show);
  section.addEventListener('paint:replay', () => {
    show();
    if (canReveal()) {
      // Hide offscreen groups before scrolling, even if image decoding is still underway.
      arm();
      const replay = cycle;
      void loadMasks().catch(() => {
        if (cycle === replay) show();
      });
    }
  });
  section.addEventListener('focusin', (event) => {
    if (event.target !== section) show();
  });
  section.addEventListener('animationend', (event) => {
    if (event.animationName === 'section-paint-in' && event.target instanceof HTMLElement) {
      finishGroup(event.target);
    }
  });
  section.addEventListener('animationcancel', (event) => {
    const group = event.target;
    if (
      event.animationName === 'section-paint-in' &&
      group instanceof HTMLElement &&
      playing.has(group) &&
      !group.getAnimations().some((animation) => animation.playState === 'running')
    ) {
      finishGroup(group);
    }
  });
  window.addEventListener('resize', show);
  window.addEventListener('pagehide', show);
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && playing.size) show();
  });
  const targetsSection = () => {
    const target = document.getElementById(location.hash.slice(1));
    return section.contains(target);
  };
  window.addEventListener('hashchange', () => {
    if (targetsSection()) show();
  });
  reduced.addEventListener('change', show);

  function canReveal() {
    return (
      desktop.matches &&
      !reduced.matches &&
      typeof CSS.registerProperty === 'function' &&
      CSS.supports('mask-composite', 'intersect') &&
      'IntersectionObserver' in window
    );
  }

  function arm() {
    const armed = cycle;
    const header = document.querySelector('.site-header')?.getBoundingClientRect().height ?? 0;
    const viewportHeight = Math.max(1, innerHeight - header);
    section.dataset.paintReady = '';
    for (const group of groups) {
      const name = group.dataset.paint;
      if (!name || !Object.hasOwn(rhythm, name)) {
        if (import.meta.env.DEV)
          console.warn(`[Floración] Grupo desconocido en #${section.id}: ${name ?? '(vacío)'}`);
        continue;
      }
      const isLimited = limitedGroups.has(name);
      const { width, height, top, bottom } = group.getBoundingClientRect();
      // Keep groups already in view legible on deep links and slow loads.
      if (!width || !height || (top < innerHeight && bottom > header)) continue;
      const [delay, duration] = rhythm[name as keyof typeof rhythm];
      const threshold = Math.min(0.3, (viewportHeight * 0.3) / height);
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (cycle !== armed || !entry?.isIntersecting || entry.intersectionRatio < threshold)
            return;
          observer.disconnect();
          if (!masksReady || (isLimited && activeContent.size >= 2)) {
            finishGroup(group);
            return;
          }
          if (isLimited) activeContent.add(group);
          group.dataset.paintState = 'playing';
          playing.set(
            group,
            window.setTimeout(() => finishGroup(group), duration + delay + 200),
          );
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

  if (!targetsSection() && canReveal()) {
    const initial = cycle;
    void loadMasks()
      .then(() => {
        if (cycle === initial) arm();
      })
      .catch(() => {
        if (cycle === initial) show();
      });
  }
}

for (const section of document.querySelectorAll<HTMLElement>('[data-section-reveal]')) {
  const hash = location.hash;
  const target = document.getElementById(hash.slice(1));
  if (target && section.contains(target)) {
    requestAnimationFrame(() => {
      if (location.hash === hash) target.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  }
  mountSectionReveal(section);
}
