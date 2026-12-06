export interface RunContext {
  variant: 'A' | 'C' | 'D';
  pass: 'primera' | 'caliente';
  trigger: 'viewport' | 'repetición';
  preparationMs: number;
}

const round = (value: number) => Number(value.toFixed(2));

export function measure(context: RunContext) {
  const begin = performance.now();
  const season = document.documentElement.dataset.season;
  const viewport = { width: innerWidth, height: innerHeight, dpr: devicePixelRatio };
  const frames: number[] = [];
  const tasks: PerformanceEntry[] = [];
  const supportsLongTasks =
    typeof PerformanceObserver !== 'undefined' &&
    PerformanceObserver.supportedEntryTypes?.includes('longtask');
  const observer = supportsLongTasks
    ? new PerformanceObserver((list) => tasks.push(...list.getEntries()))
    : undefined;
  observer?.observe({ type: 'longtask' });
  let previous: number | undefined;
  let frame = requestAnimationFrame(sample);

  function sample(now: number) {
    if (previous !== undefined) frames.push(now - previous);
    previous = now;
    frame = requestAnimationFrame(sample);
  }

  return (groups: string[], status: 'completa' | 'interrumpida' | 'respaldo') => {
    const end = performance.now();
    cancelAnimationFrame(frame);
    if (observer) tasks.push(...observer.takeRecords());
    observer?.disconnect();
    const sorted = [...frames].sort((left, right) => left - right);
    const percentile = (p: number) =>
      sorted.length ? round(sorted[Math.ceil(p * sorted.length) - 1]!) : null;
    const elapsed = frames.reduce((total, duration) => total + duration, 0);
    const over25 = frames.filter((duration) => duration > 25).length;

    return {
      ...context,
      preparationMs: round(context.preparationMs),
      technique: {
        A: 'CSS: frente orgánico',
        C: 'CSS: floración y tinta orgánica',
        D: 'CSS: barrida vertical',
      }[context.variant],
      season,
      viewport,
      groups,
      status,
      durationMs: round(end - begin),
      fps: elapsed ? round((1000 * frames.length) / elapsed) : null,
      p50Ms: percentile(0.5),
      p95Ms: percentile(0.95),
      frames: frames.length,
      framesOver25Ms: over25,
      shareOver25Ms: frames.length ? round(over25 / frames.length) : null,
      longTasks: supportsLongTasks
        ? tasks
            .filter(({ startTime, duration }) => startTime < end && startTime + duration > begin)
            .map(({ startTime, duration }) => ({
              startMs: round(startTime - begin),
              durationMs: round(duration),
            }))
        : null,
    };
  };
}

export type Measurement = ReturnType<ReturnType<typeof measure>>;
