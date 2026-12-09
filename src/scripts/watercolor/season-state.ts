import { isSeason, seasonName, watercolorDesktopMedia, type Season } from '../../data/seasons';
import { canonical } from './geometry';
import type {
  Navigation,
  SeasonFrame,
  Variable,
  Visual,
  seasonController,
} from './season-transition';

declare global {
  interface Window {
    portfolioSeasonInitial?: Season;
    mountPortfolioWatercolor?: (season: Season) => HTMLElement | undefined;
  }
}

const layers = ['landscape', 'ground', 'foliage'] as const;
const seasons = Object.keys(seasonName) as Season[];
type Engine = ReturnType<typeof seasonController>;

function resting(season: Season): Navigation {
  return { phase: 'idle', confirmed: season, origin: season, destination: season, direction: 1 };
}

function readScene(board: HTMLElement) {
  const live = board.querySelector('[data-watercolor-live]');
  const tree = board.querySelector<HTMLImageElement>('[data-watercolor-tree]');
  if (!live || !tree) return;

  function layer<T extends ParentNode>(host: T, id: Variable) {
    return host.querySelector<HTMLImageElement>('img[data-layer=' + id + ']')!;
  }
  const images = {
    landscape: layer(live, 'landscape'),
    ground: layer(live, 'ground'),
    foliage: layer(live, 'foliage'),
  };
  const frames = new Map<Season, SeasonFrame>();
  for (const template of board.querySelectorAll<HTMLTemplateElement>(
    'template[data-watercolor-season]',
  )) {
    const season = template.dataset.watercolorSeason as Season;
    const get = (id: Variable): Visual => {
      const image = layer(template.content, id);
      const src = image.getAttribute('src') ?? '';
      return {
        src: src ? new URL(src, document.baseURI).href : '',
        x: Number(image.dataset.x),
        y: Number(image.dataset.y),
        scale: Number(image.dataset.scale),
        opacity: 1,
        visible: !!src,
      };
    };
    frames.set(season, {
      season,
      sharedSrc: tree.src,
      layers: { landscape: get('landscape'), ground: get('ground'), foliage: get('foliage') },
    });
  }

  function applyLayer(id: Variable, visual: Visual, decoded?: HTMLImageElement) {
    let image = images[id];
    if (visual.visible && decoded && image !== decoded) {
      // Mount the decoded node itself so the handoff never starts a new image selection.
      decoded.className = image.className;
      decoded.dataset.layer = id;
      decoded.width = canonical.width;
      decoded.height = canonical.height;
      decoded.alt = '';
      decoded.style.visibility = image.style.visibility;
      image.replaceWith(decoded);
      image = images[id] = decoded;
    }
    const x = visual.x / canonical.width;
    const y = visual.y / canonical.height;
    image.style.setProperty('--layer-x', x * 100 + '%');
    image.style.setProperty('--layer-y', y * 100 + '%');
    image.style.setProperty('--layer-right', (x + visual.scale) * 100 + '%');
    image.style.setProperty('--layer-bottom', (y + visual.scale) * 100 + '%');
    image.style.setProperty('--layer-scale', visual.scale * 100 + '%');
    image.hidden = !visual.visible;
  }

  function apply(frame: SeasonFrame, assets?: Map<string, HTMLImageElement>) {
    for (const id of layers) {
      const visual = frame.layers[id];
      applyLayer(id, visual, assets?.get(visual.src));
    }
  }

  return { board, images, frames, apply, applyLayer };
}

export function mountSeasonState() {
  const root = document.documentElement;
  const message = document.querySelector<HTMLElement>('[data-watercolor-status]');
  if (!message) return;

  const desktop = matchMedia(watercolorDesktopMedia);
  let scene: ReturnType<typeof readScene>;
  let state = resting(window.portfolioSeasonInitial ?? 'spring');
  let engine: Engine | undefined, loading: Promise<Engine | undefined> | undefined;
  let epoch = 0,
    selection = 0;
  let suspended = false;
  let navigationLocked = false;
  let stopWarm: (() => void) | undefined;
  const subscribers = new Set<() => void>();

  function renderStatus(text: string) {
    root.dataset.season = state.destination;
    if (scene) scene.board.dataset.seasonPhase = state.phase;
    message!.textContent = text;
    for (const notify of subscribers) notify();
  }

  function status(navigation: Navigation, text: string) {
    state = navigation;
    renderStatus(text);
  }

  function getEngine() {
    if (engine) return Promise.resolve(engine);
    const currentScene = scene;
    if (!currentScene || !desktop.matches || suspended) return Promise.resolve(undefined);
    const generation = epoch;
    loading ??= import('./season-transition')
      .then(({ seasonController }) => {
        if (suspended || generation !== epoch || !desktop.matches) return;
        engine = seasonController({
          board: currentScene.board,
          images: currentScene.images,
          initial: currentScene.frames.get(state.confirmed)!,
          apply(frame, assets) {
            if (scene === currentScene) currentScene.apply(frame, assets);
          },
          applyLayer(id, layer, image) {
            if (scene === currentScene) currentScene.applyLayer(id, layer, image);
          },
          status,
        });
        return engine;
      })
      .finally(() => {
        if (generation === epoch) loading = undefined;
      });
    return loading;
  }

  function canSelect(target: Season) {
    return (
      !navigationLocked &&
      (state.phase === 'idle' || target === state.destination || target === state.reverse)
    );
  }

  function choose(target: unknown) {
    if (suspended || !isSeason(target)) return false;
    syncScene();
    if (!canSelect(target)) return false;
    if (target === state.destination) return true;
    if (!scene) {
      status(resting(target), '');
      return true;
    }

    const id = ++selection;
    const frame = scene.frames.get(target)!;
    stopWarm?.();
    if (engine) {
      void engine.request(frame);
    } else if (target === state.confirmed) {
      status(resting(target), '');
    } else {
      status(
        {
          phase: 'preparing',
          confirmed: state.confirmed,
          origin: state.confirmed,
          destination: target,
          reverse: state.confirmed,
          direction: 1,
        },
        'Preparando ' + seasonName[target] + '…',
      );
      void getEngine()
        .then((controller) => {
          if (id === selection) void controller?.request(frame);
        })
        .catch(() => {
          if (id === selection)
            status(resting(state.confirmed), 'No se pudo preparar la transición.');
        });
    }
    return true;
  }

  function warm() {
    if (
      !scene ||
      !desktop.matches ||
      !window.requestIdleCallback ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const start = state.confirmed;
    const next = scene.frames.get(seasons[(seasons.indexOf(start) + 1) % seasons.length]!)!;
    let activity = performance.now(),
      idle = 0,
      retry = 0,
      warmed = 0;
    const scope = new AbortController();
    const { signal } = scope;
    const stop = () => {
      scope.abort();
      window.cancelIdleCallback(idle);
      window.clearTimeout(retry);
    };
    stopWarm = stop;
    for (const event of ['pointerdown', 'keydown', 'wheel'])
      window.addEventListener(
        event,
        () => {
          activity = performance.now();
        },
        { capture: true, passive: true, signal },
      );
    function schedule() {
      if (signal.aborted) return;
      idle = window.requestIdleCallback(async (deadline) => {
        if (
          signal.aborted ||
          !desktop.matches ||
          state.confirmed !== start ||
          state.phase !== 'idle'
        ) {
          stop();
          return;
        }
        const waitingForPaint =
          window.PerformanceObserver?.supportedEntryTypes?.includes('paint') &&
          !performance.getEntriesByName('first-contentful-paint').length;
        if (
          waitingForPaint ||
          navigationLocked ||
          deadline.timeRemaining() < 8 ||
          document.hidden ||
          performance.now() - activity < 300
        ) {
          retry = window.setTimeout(schedule, 300);
          return;
        }
        // Import in one idle slice; recheck the deadline and activity before decoding.
        if (!engine) {
          try {
            await getEngine();
          } catch {
            stop();
            return;
          }
          schedule();
          return;
        }
        if (!(await engine.warmNext(next)) || ++warmed >= 3) stop();
        else schedule();
      });
    }
    schedule();
  }

  function cancel() {
    if (state.phase === 'idle') return;
    ++selection;
    if (engine) engine.cancel();
    else status(resting(state.confirmed), 'Cambio de estación cancelado.');
  }

  function releaseEngine() {
    ++epoch;
    ++selection;
    stopWarm?.();
    stopWarm = undefined;
    engine?.dispose();
    engine = undefined;
    loading = undefined;
  }

  let interactionScope: AbortController | undefined;

  function scheduleWarm() {
    if (document.readyState === 'complete') warm();
    else window.addEventListener('load', warm, { once: true, signal: interactionScope?.signal });
  }

  function syncScene() {
    if (suspended) return;
    if (desktop.matches) {
      if (scene) return;
      const board = window.mountPortfolioWatercolor?.(state.destination);
      if (!board) return;
      scene = readScene(board);
      renderStatus('');
      scheduleWarm();
    } else if (scene) {
      const board = scene.board;
      const selected = state.destination;
      scene = undefined;
      releaseEngine();
      board.remove();
      for (const image of board.querySelectorAll('img')) image.removeAttribute('src');
      status(resting(selected), '');
    }
  }

  function listen() {
    interactionScope = new AbortController();
    const { signal } = interactionScope;
    window.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape') cancel();
      },
      { signal },
    );
    desktop.addEventListener('change', syncScene, { signal });
    // Run before the engine's resize listener can prepare a desktop scene on mobile.
    window.addEventListener('resize', syncScene, { signal });
  }
  window.addEventListener('pagehide', () => {
    suspended = true;
    interactionScope?.abort();
    releaseEngine();
    status(resting(state.confirmed), '');
  });
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted || !suspended) return;
    suspended = false;
    listen();
    const previous = scene;
    syncScene();
    if (previous && scene === previous) scheduleWarm();
  });

  listen();
  syncScene();
  renderStatus('');
  return {
    choose,
    canSelect,
    setNavigationLocked(locked: boolean) {
      navigationLocked = locked;
      for (const notify of subscribers) notify();
    },
    state: (): Readonly<Navigation> => state,
    subscribe(notify: () => void) {
      subscribers.add(notify);
    },
  };
}
