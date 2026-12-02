import { dims, field, type ArrivalCache, type Point } from './field';

const pigments = {
  spring: '#52786b',
  summer: '#958055',
  autumn: '#a46857',
  winter: '#647f90',
};

export function navigationSurface(signal: AbortSignal) {
  const root = document.documentElement;
  const [w, h] = dims(root.clientWidth, window.innerHeight, 420);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Canvas 2D no disponible');
  canvas.width = w;
  canvas.height = h;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.dataset.watercolorCurtain = '';
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: '100%',
    height: '100%',
    zIndex: '120',
    touchAction: 'none',
  });
  document.body.append(canvas);
  signal.addEventListener('abort', dispose, { once: true });
  const arrivals: ArrivalCache = new Map();
  const season = root.dataset.season as keyof typeof pigments;
  const pigment = pigments[season] ?? pigments.spring;

  function mask(origin: Point, returning: boolean, seed = 34) {
    // Lab paperWash. Blend the pigment into opaque paper at the handoff.
    const paper = '#f7f3e9';
    const color =
      '#' +
      [1, 3, 5]
        .map((offset) => {
          const base = parseInt(paper.slice(offset, offset + 2), 16);
          const tone = parseInt(pigment.slice(offset, offset + 2), 16);
          return Math.round(base + (tone - base) * (returning ? 0.16 : 0.28))
            .toString(16)
            .padStart(2, '0');
        })
        .join('');
    return field(w, h, origin, { seed, irregularity: 0.62, softness: 0.46, color }, arrivals);
  }

  function dispose() {
    signal.removeEventListener('abort', dispose);
    canvas.remove();
    canvas.width = canvas.height = 0;
  }

  return {
    mask,
    draw(layer: ReturnType<typeof mask>, progress: number) {
      layer.render(progress, 0.72);
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(layer.canvas, 0, 0);
    },
    dispose,
  };
}
