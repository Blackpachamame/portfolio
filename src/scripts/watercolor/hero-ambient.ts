import { isSeason, watercolorDesktopMedia, type Season } from '../../data/seasons';

const fadeDuration = 280;

function mountHeroAmbient(hero: HTMLElement) {
  const desktop = matchMedia(watercolorDesktopMedia);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  let disconnect: (() => void) | undefined;

  function connect() {
    if (!desktop.matches || reduced.matches) {
      disconnect?.();
      return;
    }
    if (disconnect) return;

    let visible = false;
    let fade = 0;
    let current: { season: Season; layer: HTMLElement } | undefined;
    const scope = new AbortController();
    const { signal } = scope;

    function stopFade() {
      window.clearTimeout(fade);
      fade = 0;
      current?.layer.removeAttribute('data-ambient-leaving');
    }

    function removeLayer() {
      stopFade();
      current?.layer.remove();
      current = undefined;
    }

    function sync() {
      const host = hero.querySelector<HTMLElement>('[data-hero-ambient]');
      const season = root.dataset.season;
      if (!host || !isSeason(season)) {
        removeLayer();
        return;
      }
      if (current && current.layer.parentElement !== host) removeLayer();

      const paused = !visible || document.hidden;
      host.toggleAttribute('data-ambient-paused', paused);
      if (current?.season === season) {
        if (fade) stopFade();
        return;
      }
      if (paused) {
        removeLayer();
        return;
      }
      if (current) {
        if (!fade) {
          current.layer.dataset.ambientLeaving = '';
          fade = window.setTimeout(() => {
            removeLayer();
            sync();
          }, fadeDuration);
        }
        return;
      }

      const template = host.querySelector<HTMLTemplateElement>(
        `template[data-ambient-season="${season}"]`,
      );
      const layer = template?.content.firstElementChild?.cloneNode(true);
      if (!(layer instanceof HTMLElement)) return;
      layer.dataset.ambientEffect = season;
      layer.style.setProperty('--ambient-fade-duration', fadeDuration + 'ms');
      for (const [index, particle] of [...layer.children].entries()) {
        if (!(particle instanceof HTMLElement)) continue;
        const duration = (season === 'summer' ? 14 : 10) + ((index * 7) % 8);
        const phase = (0.16 + index * 0.618) % 1;
        particle.style.setProperty('--ambient-duration', duration + 's');
        particle.style.setProperty('--ambient-delay', -duration * phase + 's');
      }
      host.append(layer);
      current = { season, layer };
    }

    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    intersection.observe(hero);
    const changes = new MutationObserver(sync);
    changes.observe(root, { attributes: true, attributeFilter: ['data-season'] });
    changes.observe(hero, { childList: true });
    document.addEventListener('visibilitychange', sync, { signal });

    disconnect = () => {
      scope.abort();
      intersection.disconnect();
      changes.disconnect();
      removeLayer();
      disconnect = undefined;
    };
  }

  desktop.addEventListener('change', connect);
  reduced.addEventListener('change', connect);
  window.addEventListener('pagehide', () => disconnect?.());
  window.addEventListener('pageshow', connect);
  connect();
}

const hero = document.querySelector<HTMLElement>('[data-watercolor-hero]');
if (hero && 'IntersectionObserver' in window) mountHeroAmbient(hero);
