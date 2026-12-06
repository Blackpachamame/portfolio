import edge from '../../assets/watercolor/reveal/ink-edge.webp?url';
import wash from '../../assets/watercolor/reveal/paper-wash.webp?url';
import detailsWash from '../../assets/watercolor/reveal/details-wash.webp?url';
import brushGrain from '../../assets/watercolor/reveal/brush-grain.webp?url';
import bloom from '../../assets/watercolor/reveal/bloom-frames.webp?url';
export const rhythm = {
  pigment: [0, 820],
  branch: [90, 900],
  title: [175, 860],
  lead: [265, 840],
  copy: [340, 840],
  wash: [260, 800],
  rule: [355, 790],
  details: [430, 780],
} as const;

export async function prepareMasks() {
  const decoded = [edge, wash, detailsWash, brushGrain, bloom].map((source) => {
    const image = new Image();
    image.src = source;
    return image.decode();
  });
  let timer = 0;
  const timeout = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => reject(new Error('Máscaras no disponibles')), 1800);
  });
  try {
    await Promise.race([Promise.all(decoded), timeout]);
  } finally {
    window.clearTimeout(timer);
  }
}
