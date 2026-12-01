export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export const seasonName: Record<Season, string> = {
  spring: 'Primavera',
  summer: 'Verano',
  autumn: 'Otoño',
  winter: 'Invierno',
};
export function isSeason(value: unknown): value is Season {
  return typeof value === 'string' && Object.hasOwn(seasonName, value);
}

export const seasonCalendar = [
  'summer',
  'summer',
  'autumn',
  'autumn',
  'autumn',
  'winter',
  'winter',
  'winter',
  'spring',
  'spring',
  'spring',
  'summer',
] as const satisfies readonly Season[];

export const treeMedia = '(min-width: 1024px) and (min-height: 560px)';
export const watercolorDesktopMedia = '(min-width: 64rem)';
