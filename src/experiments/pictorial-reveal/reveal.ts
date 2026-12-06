import { measure, type Measurement, type RunContext } from './measure';
import { previewNavigation } from './navigation';

import { prepareMasks, rhythm } from '../../scripts/watercolor/reveal-masks';

function setup(profile: HTMLElement, panel: HTMLElement) {
  const variant = panel.querySelector<HTMLSelectElement>('[data-paint-variant]')!;
  const replay = panel.querySelector<HTMLButtonElement>('[data-paint-replay]')!;
  const final = panel.querySelector<HTMLButtonElement>('[data-paint-final]')!;
  const output = panel.querySelector<HTMLElement>('[data-paint-metrics]')!;
  const status = panel.querySelector<HTMLElement>('[data-paint-status]')!;
  const save = panel.querySelector<HTMLButtonElement>('[data-paint-export]')!;
  const parts = [...profile.querySelectorAll<HTMLElement>('[data-paint]')].map((node) => {
    const name = node.dataset.paint as keyof typeof rhythm;
    const [delay, duration] = rhythm[name];
    node.style.setProperty('--paint-delay', delay + 'ms');
    node.style.setProperty('--paint-duration', duration + 'ms');
    return { node, name, delay, duration };
  });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const executions: Measurement[] = [];
  const attempted = new Set<RunContext['variant']>();
  const observers: IntersectionObserver[] = [];
  const active = new Map<HTMLElement, number>();
  let recording: ReturnType<typeof measure> | undefined;
  let groups: string[] = [];
  let ready = false;
  let maskTime = 0;
  let trigger: RunContext['trigger'] = 'viewport';

  function finish(result: Measurement['status']) {
    if (!recording) return;
    const sample = recording(groups, result);
    recording = undefined;
    groups = [];
    executions.push(sample);
    if (executions.length > 60) executions.shift();
    output.textContent = [
      `${sample.variant} · ${sample.pass} · ${sample.status}`,
      `${sample.season} · ${sample.viewport.width} × ${sample.viewport.height} · DPR ${sample.viewport.dpr}`,
      `Preparación ${sample.preparationMs} ms · Revelado ${sample.durationMs} ms`,
      `${sample.fps ?? '—'} FPS · p50 ${sample.p50Ms ?? '—'} ms · p95 ${sample.p95Ms ?? '—'} ms`,
      `>25 ms ${sample.framesOver25Ms}/${sample.frames} · Tareas largas ${sample.longTasks?.length ?? '—'}`,
      `${executions.length} ejecuciones en la sesión`,
    ].join('\n');
    status.textContent = 'Medición registrada.';
    save.disabled = false;
  }

  function show(result: Measurement['status'] = 'interrumpida') {
    for (const observer of observers.splice(0)) observer.disconnect();
    for (const timer of active.values()) window.clearTimeout(timer);
    active.clear();
    delete profile.dataset.paintReady;
    for (const { node } of parts) delete node.dataset.paintState;
    finish(result);
  }

  function start(part: (typeof parts)[number]) {
    if (part.node.dataset.paintState !== 'waiting') return;
    if (!recording) {
      const choice = variant.value === 'C' || variant.value === 'D' ? variant.value : 'A';
      recording = measure({
        variant: choice,
        pass: attempted.has(choice) ? 'caliente' : 'primera',
        trigger,
        preparationMs: maskTime,
      });
      maskTime = 0;
      attempted.add(choice);
    }
    groups.push(part.name);
    part.node.dataset.paintState = 'playing';
    const timer = window.setTimeout(() => show('respaldo'), part.duration + part.delay + 200);
    active.set(part.node, timer);
    status.textContent = 'Revelando Perfil…';
  }

  function arm() {
    if (!ready || reduced.matches) return;
    profile.dataset.paintReady = '';
    const headerHeight =
      document.querySelector('.site-header')?.getBoundingClientRect().height ?? 0;
    const viewportHeight = Math.max(1, innerHeight - headerHeight);

    for (const part of parts) {
      const { height, width } = part.node.getBoundingClientRect();
      if (!height || !width) continue;
      // Very tall text can exceed the viewport at higher zoom.
      const threshold = Math.min(0.3, (viewportHeight * 0.3) / height);
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (!entry?.isIntersecting || entry.intersectionRatio < threshold) return;
          observer.disconnect();
          start(part);
        },
        { rootMargin: `-${Math.round(headerHeight)}px 0px 0px`, threshold },
      );
      part.node.dataset.paintState = 'waiting';
      observers.push(observer);
      observer.observe(part.node);
    }
  }

  const navigation = previewNavigation(profile, reduced, show);
  const hashInProfile = () => location.hash === '#perfil' || location.hash === '#perfil-title';
  const showIfOutside = () => {
    const heading = profile.querySelector('h2')!.getBoundingClientRect();
    const header = document.querySelector('.site-header')?.getBoundingClientRect().height ?? 0;
    if (heading.top < header || heading.bottom > innerHeight) navigation.jump(profile);
  };

  if (hashInProfile()) {
    requestAnimationFrame(() => {
      if (hashInProfile()) navigation.jump(document.getElementById(location.hash.slice(1))!);
    });
  }

  profile.addEventListener('animationend', (event) => {
    if (!event.animationName.startsWith('profile-paint-') || !(event.target instanceof HTMLElement))
      return;
    const timer = active.get(event.target);
    if (timer === undefined) return;
    active.delete(event.target);
    window.clearTimeout(timer);
    delete event.target.dataset.paintState;
    if (!active.size) finish('completa');
  });
  profile.addEventListener('animationcancel', (event) => {
    if (event.target instanceof HTMLElement && active.has(event.target)) show();
  });
  profile.addEventListener('focusin', () => show());

  variant.addEventListener('change', () => {
    if (active.size) show();
    profile.dataset.variant = variant.value;
  });
  replay.addEventListener('click', () => {
    navigation.stop();
    show();
    trigger = 'repetición';
    showIfOutside();
    arm();
  });
  final.addEventListener('click', () => {
    navigation.stop();
    show();
    showIfOutside();
    status.textContent = 'Composición final.';
  });
  save.addEventListener('click', () => {
    const file = new Blob([JSON.stringify({ version: 1, executions }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'mediciones-revelado-perfil.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  const syncMotion = () => {
    replay.disabled = !ready || reduced.matches;
    if (reduced.matches) show();
  };
  reduced.addEventListener('change', syncMotion);
  window.addEventListener('resize', () => show());
  window.addEventListener('pagehide', () => show());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) show();
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && active.size) show();
  });

  profile.dataset.variant = variant.value;
  panel.hidden = false;
  replay.disabled = true;
  const started = performance.now();
  if (
    typeof CSS.registerProperty !== 'function' ||
    !CSS.supports('mask-composite', 'intersect') ||
    !('IntersectionObserver' in window)
  ) {
    status.textContent =
      'Composición estática. Este navegador no admite las máscaras del revelado.';
    return;
  }
  void prepareMasks()
    .then(() => {
      maskTime = performance.now() - started;
      ready = true;
      syncMotion();
      // Do not hide ink that is already on screen or a direct anchor destination.
      const { top, bottom } = profile.getBoundingClientRect();
      const header = document.querySelector('.site-header')?.getBoundingClientRect().height ?? 0;
      if (!hashInProfile() && (top >= innerHeight - 1 || bottom <= header)) arm();
    })
    .catch(() => {
      show('respaldo');
      status.textContent = 'Composición estática. No se pudieron preparar las máscaras.';
    });
}

const profile = document.querySelector<HTMLElement>('.paint-profile');
const panel = document.querySelector<HTMLElement>('.paint-controls');
if (profile && panel) setup(profile, panel);
